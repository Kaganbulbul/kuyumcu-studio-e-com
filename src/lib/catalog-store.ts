import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createClient, type Client, type InValue, type Transaction } from "@libsql/client";
import { products } from "./catalog.ts";
import { defaultCategories } from "./categories.ts";
import { foldText } from "./catalog-filter.ts";
import { customMarginCategories, defaultMarginBasisPoints, defaultProfitMode, evaluatePrice, marginFor, type ProfitMode } from "./pricing.ts";
import { demoPricing } from "./demo-pricing.ts";
import { defaultSiteContent, type SiteContent } from "./site-content.ts";

// Prices return to the target this often, without waiting for the threshold band.
const refreshIntervalMs = 10 * 60 * 1000;
// Scheduled checks may start slightly early.
const refreshToleranceMs = 30 * 1000;

export type CatalogProduct = (typeof products)[number] & {
  priceKurus: number | null;
  hasPhoto: boolean;
  photoIds: number[];
  bestSellerRank: number | null;
  weightMilligrams: number | null;
  purityMillesimal: number | null;
  /** 1 when the shop sells this product online through ikas. */
  onlineSale: number;
  stock: number;
  /** What ikas last received; null until the first successful sync. */
  ikasPriceKurus: number | null;
  ikasListed: number | null;
  ikasUrl: string | null;
  ikasError: string | null;
  /** 1 when the shop's lawyer approved the m. 15/1-a withdrawal exception for this product. */
  withdrawalExempt: number;
  /** Product-specific details typed in the panel, one per line ("Uzunluk: 2,3 cm"). */
  features: string;
};

type PriceRow = {
  id: string;
  category: string;
  profitMode: ProfitMode;
  /** The product's own percentage in basis points; null follows the shop-wide rate. */
  marginBp: number | null;
  weightMilligrams: number;
  purityMillesimal: number;
  additionalMillesimal: number;
  priceKurus: number | null;
};

type Row = Record<string, unknown>;

// One small async interface over a libSQL client or an open transaction.
// Locally it reads the SQLite file; on a host without a disk it talks to Turso.
type Db = {
  exec(sql: string): Promise<void>;
  get<T = Row>(sql: string, ...args: InValue[]): Promise<T | undefined>;
  all<T = Row>(sql: string, ...args: InValue[]): Promise<T[]>;
  run(sql: string, ...args: InValue[]): Promise<{ changes: number; lastInsertRowid: number }>;
  transaction<T>(operation: (db: Db) => Promise<T>): Promise<T>;
};

function wrap(target: Client | Transaction, client: Client): Db {
  const query = async (sql: string, args: InValue[]) => {
    const result = await target.execute({ sql, args });
    // Client components need plain objects, and BLOBs come back as ArrayBuffer.
    return result.rows.map((row) => Object.fromEntries(result.columns.map((column, index) => {
      const value = row[index];
      return [column, value instanceof ArrayBuffer ? new Uint8Array(value) : value];
    })));
  };
  const db: Db = {
    exec: (sql) => target.executeMultiple(sql),
    get: async <T>(sql: string, ...args: InValue[]) => (await query(sql, args))[0] as T | undefined,
    all: async <T>(sql: string, ...args: InValue[]) => (await query(sql, args)) as T[],
    run: async (sql, ...args) => {
      const result = await target.execute({ sql, args });
      return { changes: result.rowsAffected, lastInsertRowid: Number(result.lastInsertRowid ?? 0) };
    },
    transaction: async (operation) => {
      // Nested calls reuse the open transaction.
      if (target !== client) return operation(db);
      const tx = await client.transaction("write");
      try {
        const result = await operation(wrap(tx, client));
        await tx.commit();
        return result;
      } catch (error) {
        await tx.rollback();
        throw error;
      } finally {
        tx.close();
      }
    },
  };
  return db;
}

function openClient() {
  const remote = process.env.TURSO_DATABASE_URL;
  if (remote) return createClient({ url: remote, authToken: process.env.TURSO_AUTH_TOKEN });
  const path = resolve(/*turbopackIgnore: true*/ process.env.KUYUMCU_DB_PATH ?? ".data/catalog.sqlite");
  mkdirSync(dirname(path), { recursive: true });
  return createClient({ url: pathToFileURL(path).href });
}

const cache = globalThis as typeof globalThis & { kuyumcuCatalog?: { key: string; ready: Promise<Db> } };

function connect() {
  // Tests change KUYUMCU_DB_PATH at runtime, so the connection follows it.
  const key = `${process.env.TURSO_DATABASE_URL ?? ""}|${process.env.KUYUMCU_DB_PATH ?? ""}`;
  if (cache.kuyumcuCatalog?.key !== key) {
    const client = openClient();
    const ready = migrate(wrap(client, client));
    cache.kuyumcuCatalog = { key, ready };
    // A failed start (for example a network error) is retried on the next request.
    ready.catch(() => { if (cache.kuyumcuCatalog?.ready === ready) cache.kuyumcuCatalog = undefined; });
  }
  return cache.kuyumcuCatalog.ready;
}

async function withCatalog<T>(operation: (db: Db) => Promise<T>): Promise<T> {
  return operation(await connect());
}

async function migrate(db: Db) {
  if (!process.env.TURSO_DATABASE_URL) await db.exec("PRAGMA busy_timeout = 5000");
  // Turso does not allow writing PRAGMA user_version, so the version lives in a table.
  // Catalogs created before that keep their user_version until the next migration.
  const schemaVersion = async (target: Db) => {
    const table = await target.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_version'");
    if (table) return Number((await target.get<{ version: number }>("SELECT version FROM schema_version"))?.version ?? 0);
    return Number((await target.get<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0);
  };
  const step = async (from: number, operation: (tx: Db) => Promise<void>) => {
    if (await schemaVersion(db) !== from) return;
    await db.transaction(async (tx) => {
      if (await schemaVersion(tx) !== from) return;
      await operation(tx);
      await tx.exec("CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL) STRICT; DELETE FROM schema_version;");
      await tx.run("INSERT INTO schema_version (version) VALUES (?)", from + 1);
    });
  };
  await step(0, async (db) => {
    await db.exec(`
      CREATE TABLE products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        material TEXT NOT NULL,
        description TEXT NOT NULL,
        weight_mg INTEGER,
        purity_millesimal INTEGER,
        additional_millesimal INTEGER,
        price_kurus INTEGER
      ) STRICT;
      CREATE TABLE quote_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        rate_kurus INTEGER NOT NULL,
        observed_at TEXT NOT NULL
      ) STRICT;
      CREATE TABLE price_history (
        id INTEGER PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id),
        previous_price_kurus INTEGER,
        price_kurus INTEGER NOT NULL,
        rate_kurus INTEGER NOT NULL,
        observed_at TEXT NOT NULL,
        reason TEXT NOT NULL
      ) STRICT;
    `);
    for (const product of products) {
      const pricing = demoPricing[product.id];
      await db.run(`
        INSERT INTO products
          (id, name, category, material, description, weight_mg, purity_millesimal, additional_millesimal)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
        product.id, product.name, product.category, product.material, product.description,
        pricing?.weightMilligrams ?? null, pricing?.purityMillesimal ?? null, pricing?.additionalMillesimal ?? null,
      );
    }
  });
  await step(1, (db) => db.exec(`
    ALTER TABLE products ADD COLUMN published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1));
    ALTER TABLE products ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE products ADD COLUMN photo BLOB;
    ALTER TABLE products ADD COLUMN photo_type TEXT;
    CREATE TABLE shop_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      whatsapp TEXT NOT NULL,
      address TEXT NOT NULL,
      website TEXT NOT NULL
    ) STRICT;
    CREATE TABLE panel_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    ) STRICT;
  `));
  await step(2, (db) => db.exec(`
    CREATE TABLE quote_check (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      started_at TEXT NOT NULL,
      succeeded INTEGER NOT NULL CHECK (succeeded IN (0, 1))
    ) STRICT;
  `));
  await step(3, async (db) => {
    await addDemoCatalog(db);
  });
  await step(4, (db) => db.exec(`
    ALTER TABLE quote_state ADD COLUMN refreshed_at TEXT;
  `));
  await step(5, async (db) => {
    await db.exec(`
      UPDATE products SET category = 'Yüzük' WHERE category = 'Alyans';
      UPDATE products SET category = 'Setler' WHERE category = 'Set';
      UPDATE products SET category = 'Sarrafiye grubu' WHERE category = 'Sarrafiye';
      ALTER TABLE shop_settings ADD COLUMN phone TEXT NOT NULL DEFAULT '';
      ALTER TABLE shop_settings ADD COLUMN email TEXT NOT NULL DEFAULT '';
      ALTER TABLE shop_settings ADD COLUMN legal_name TEXT NOT NULL DEFAULT '';
      ALTER TABLE shop_settings ADD COLUMN history TEXT NOT NULL DEFAULT '';
    `);
    await addDemoCatalog(db);
  });
  await step(6, async (db) => {
    // Let the demo quarter coin take its corrected weight and price below.
    await db.exec(`
      UPDATE products SET weight_mg = NULL, purity_millesimal = NULL, additional_millesimal = NULL
      WHERE id = 'ceyrek-altin' AND revision = 0 AND weight_mg = 1750
    `);
    await addDemoCatalog(db);
  });
  await step(7, async (db) => {
    await addDemoCatalog(db);
  });
  await step(8, (db) => db.exec(`
    CREATE TABLE product_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id TEXT NOT NULL REFERENCES products(id),
      position INTEGER NOT NULL,
      full BLOB NOT NULL,
      small BLOB NOT NULL,
      type TEXT NOT NULL
    ) STRICT;
    CREATE INDEX product_photos_order ON product_photos (product_id, position);
    INSERT INTO product_photos (product_id, position, full, small, type)
      SELECT id, 0, photo, photo, photo_type FROM products WHERE photo IS NOT NULL AND photo_type IS NOT NULL;
    UPDATE products SET photo = NULL, photo_type = NULL;
    ALTER TABLE products ADD COLUMN best_seller_rank INTEGER;
    CREATE TABLE site_content (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    CREATE TABLE site_images (id INTEGER PRIMARY KEY AUTOINCREMENT, bytes BLOB NOT NULL, type TEXT NOT NULL) STRICT;
  `));
  await step(9, (db) => db.exec(`
    CREATE TABLE requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      notice TEXT NOT NULL
    ) STRICT;
  `));
  await step(10, async (db) => {
    await db.exec(`
      CREATE TABLE categories (name TEXT PRIMARY KEY, position INTEGER NOT NULL) STRICT;
      ALTER TABLE shop_settings ADD COLUMN instagram TEXT NOT NULL DEFAULT '';
    `);
    const used = (await db.all<{ category: string }>("SELECT DISTINCT category FROM products ORDER BY rowid"))
      .map((row) => row.category);
    for (const [position, name] of [...defaultCategories, ...used].entries()) {
      await db.run("INSERT INTO categories (name, position) VALUES (?, ?) ON CONFLICT(name) DO NOTHING", name, position);
    }
  });
  await step(11, (db) => db.exec(`
    CREATE TABLE login_failures (key TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
    CREATE INDEX login_failures_key ON login_failures (key, at);
  `));
  await step(12, (db) => db.exec(`
    CREATE TABLE price_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      custom_margin_bp INTEGER NOT NULL
    ) STRICT;
  `));
  // Online sale through ikas: what the shop wants to sell, and what was last sent to ikas.
  await step(13, (db) => db.exec(`
    ALTER TABLE products ADD COLUMN online_sale INTEGER NOT NULL DEFAULT 0 CHECK (online_sale IN (0, 1));
    ALTER TABLE products ADD COLUMN stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0);
    CREATE TABLE ikas_links (
      product_id TEXT PRIMARY KEY REFERENCES products(id),
      ikas_product_id TEXT,
      ikas_variant_id TEXT,
      storefront_url TEXT,
      synced_name TEXT,
      synced_price_kurus INTEGER,
      synced_stock INTEGER,
      synced_for_sale INTEGER NOT NULL DEFAULT 0 CHECK (synced_for_sale IN (0, 1)),
      synced_at TEXT,
      error TEXT
    ) STRICT;
    CREATE TABLE ikas_sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      mode TEXT NOT NULL,
      reason TEXT NOT NULL,
      sent INTEGER NOT NULL,
      failed INTEGER NOT NULL
    ) STRICT;
  `));
  // Withdrawal exception (Mesafeli Sözleşmeler Yönetmeliği m. 15/1-a), set per product after legal approval.
  await step(14, (db) => db.exec(`
    ALTER TABLE products ADD COLUMN withdrawal_exempt INTEGER NOT NULL DEFAULT 0 CHECK (withdrawal_exempt IN (0, 1));
  `));
  // Profit per product: the shop-wide percentage or added millesimal. Existing products keep what their group used.
  await step(15, async (db) => {
    await db.exec(`
      ALTER TABLE products ADD COLUMN profit_mode TEXT NOT NULL DEFAULT 'millesimal' CHECK (profit_mode IN ('percent', 'millesimal'));
    `);
    await db.run(`UPDATE products SET profit_mode = 'percent' WHERE category IN (${customMarginCategories.map(() => "?").join(", ")})`,
      ...customMarginCategories);
  });
  // Product details shown under "Ürün özellikleri", one per line.
  await step(16, (db) => db.exec(`
    ALTER TABLE products ADD COLUMN features TEXT NOT NULL DEFAULT '';
  `));
  // A percentage product may carry its own rate; null follows the shop-wide rate.
  await step(17, (db) => db.exec(`
    ALTER TABLE products ADD COLUMN margin_bp INTEGER CHECK (margin_bp IS NULL OR (margin_bp >= 0 AND margin_bp <= 2000));
  `));
  return db;
}

// Markup of the gram gold and coin groups, in basis points. Older catalogs fall back to the default.
async function readCustomMargin(db: Db) {
  const table = await db.get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'price_settings'");
  if (!table) return defaultMarginBasisPoints;
  const row = await db.get<{ margin: number }>("SELECT custom_margin_bp AS margin FROM price_settings WHERE id = 1");
  return row ? Number(row.margin) : defaultMarginBasisPoints;
}

// Brings catalogs created before every category had a demo product up to date.
// Products edited in the panel (revision > 0) are left alone.
async function addDemoCatalog(db: Db) {
  const quote = await db.get<{ rate_kurus: number; observed_at: string }>(
    "SELECT rate_kurus, observed_at FROM quote_state WHERE id = 1",
  );
  const customMargin = await readCustomMargin(db);
  for (const product of products) {
    // Runs inside older migration steps, before profit_mode exists: step 15 sets it from the group.
    const profitMode = defaultProfitMode(product.category);
    await db.run(`
      INSERT INTO products (id, name, category, material, description)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
    `, product.id, product.name, product.category, product.material, product.description);
    await db.run(`
      UPDATE products SET name = ?, category = ?, material = ?, description = ? WHERE id = ? AND revision = 0
    `, product.name, product.category, product.material, product.description, product.id);
    const pricing = demoPricing[product.id];
    if (!pricing) continue;
    const priceKurus = quote ? evaluatePrice({
      ...pricing, quoteKurusPerGram: quote.rate_kurus, marginBasisPoints: marginFor(profitMode, customMargin),
    }).priceKurus : null;
    const { changes } = await db.run(`
      UPDATE products SET weight_mg = ?, purity_millesimal = ?, additional_millesimal = ?, price_kurus = ?
      WHERE id = ? AND revision = 0 AND weight_mg IS NULL AND purity_millesimal IS NULL
        AND additional_millesimal IS NULL
    `, pricing.weightMilligrams, pricing.purityMillesimal, pricing.additionalMillesimal, priceKurus, product.id);
    if (changes && quote && priceKurus !== null) {
      await db.run(`
        INSERT INTO price_history (product_id, previous_price_kurus, price_kurus, rate_kurus, observed_at, reason)
        VALUES (?, NULL, ?, ?, ?, 'initialize')
      `, product.id, priceKurus, quote.rate_kurus, quote.observed_at);
    }
  }
}

// Products follow the order of their category. Products in a missing category go last.
const categoryOrder = "COALESCE((SELECT position FROM categories WHERE categories.name = products.category), 1e9)";

export function listCategories() {
  return withCatalog(async (db) => (await db.all<{ name: string }>("SELECT name FROM categories ORDER BY position, name"))
    .map((row) => row.name));
}

export function listCategoryCounts() {
  return withCatalog((db) => db.all<{ name: string; products: number }>(`
    SELECT name, (SELECT count(*) FROM products WHERE products.category = categories.name) AS products
    FROM categories ORDER BY position, name
  `));
}

export const categoryNameLimit = 40;

/** Returns the stored name, or undefined when a category with the same name already exists. */
export function addCategory(name: string) {
  return withCatalog((db) => db.transaction(async (db) => {
    const names = (await db.all<{ name: string }>("SELECT name FROM categories")).map((row) => row.name);
    if (names.some((existing) => foldText(existing) === foldText(name))) return undefined;
    const next = await db.get<{ position: number }>("SELECT COALESCE(max(position) + 1, 0) AS position FROM categories");
    await db.run("INSERT INTO categories (name, position) VALUES (?, ?)", name, next?.position ?? 0);
    return name;
  }));
}

export function deleteCategory(name: string) {
  return withCatalog((db) => db.transaction(async (db) => {
    const used = await db.get<{ count: number }>("SELECT count(*) AS count FROM products WHERE category = ?", name);
    if (used && used.count > 0) return "in-use" as const;
    return (await db.run("DELETE FROM categories WHERE name = ?", name)).changes ? "deleted" as const : "missing" as const;
  }));
}

const publicProductFields = `id, name, category, material, description, price_kurus AS priceKurus,
  (SELECT group_concat(id) FROM (
    SELECT photo.id FROM product_photos AS photo WHERE photo.product_id = products.id ORDER BY photo.position
  )) AS photoList,
  best_seller_rank AS bestSellerRank, weight_mg AS weightMilligrams, purity_millesimal AS purityMillesimal,
  online_sale AS onlineSale, stock, withdrawal_exempt AS withdrawalExempt, features,
  (SELECT synced_price_kurus FROM ikas_links WHERE product_id = products.id) AS ikasPriceKurus,
  (SELECT synced_for_sale FROM ikas_links WHERE product_id = products.id) AS ikasListed,
  (SELECT storefront_url FROM ikas_links WHERE product_id = products.id) AS ikasUrl,
  (SELECT error FROM ikas_links WHERE product_id = products.id) AS ikasError`;

function readProduct<T extends CatalogProduct>(row: Row) {
  const { photoList, ...fields } = row;
  const photoIds = typeof photoList === "string" ? photoList.split(",").map(Number) : [];
  return { ...fields, photoIds, hasPhoto: photoIds.length > 0 } as unknown as T;
}

export function listCatalogProducts() {
  return withCatalog(async (db) => {
    const rows = await db.all(`SELECT ${publicProductFields} FROM products WHERE published = 1 ORDER BY ${categoryOrder}, rowid`);
    return rows.map((row) => readProduct<CatalogProduct>(row));
  });
}

/** Whether the home page has a best sellers section to link to (same rule as listBestSellers). */
export function hasBestSellers() {
  return withCatalog(async (db) => Boolean(
    await db.get("SELECT 1 FROM products WHERE published = 1 AND best_seller_rank IS NOT NULL LIMIT 1"),
  ));
}

export function listBestSellers(products: CatalogProduct[]) {
  return products.filter((product) => product.bestSellerRank !== null)
    .sort((a, b) => Number(a.bestSellerRank) - Number(b.bestSellerRank));
}

export function getCatalogProduct(id: string) {
  return withCatalog(async (db) => {
    const row = await db.get(`SELECT ${publicProductFields} FROM products WHERE id = ? AND published = 1`, id);
    return row ? readProduct<CatalogProduct>(row) : undefined;
  });
}

export function listRelatedProducts(id: string, category: string) {
  return withCatalog(async (db) => {
    const rows = await db.all(`
      SELECT ${publicProductFields} FROM products
      WHERE published = 1 AND category = ? AND id <> ?
      ORDER BY rowid LIMIT 4
    `, category, id);
    return rows.map((row) => readProduct<CatalogProduct>(row));
  });
}

export async function applyCatalogQuote(quoteKurusPerGram: number, observedAt: string) {
  if (!Number.isSafeInteger(quoteKurusPerGram) || quoteKurusPerGram <= 0 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(observedAt) ||
      !Number.isFinite(Date.parse(observedAt))) {
    throw new RangeError("Kur gözlemi geçersiz.");
  }

  return withCatalog((db) => db.transaction(async (db) => {
    const last = await db.get<{ rate_kurus: number; observed_at: string; refreshed_at: string | null }>(
      "SELECT rate_kurus, observed_at, refreshed_at FROM quote_state WHERE id = 1",
    );
    if (last && observedAt <= last.observed_at) return { status: "older-quote", updated: 0 };
    await writeQuoteCheck(db, observedAt, true);

    await db.run(`
      INSERT INTO quote_state (id, rate_kurus, observed_at) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET rate_kurus = excluded.rate_kurus, observed_at = excluded.observed_at
    `, quoteKurusPerGram, observedAt);

    const recenter = !last?.refreshed_at ||
      Date.parse(observedAt) - Date.parse(last.refreshed_at) >= refreshIntervalMs - refreshToleranceMs;
    if (recenter) await db.run("UPDATE quote_state SET refreshed_at = ? WHERE id = 1", observedAt);
    else if (last.rate_kurus === quoteKurusPerGram) return { status: "same-rate", updated: 0 };

    const customMargin = await readCustomMargin(db);
    const rows = await db.all<PriceRow>(`
      SELECT id, category, profit_mode AS profitMode, margin_bp AS marginBp, weight_mg AS weightMilligrams, purity_millesimal AS purityMillesimal,
        additional_millesimal AS additionalMillesimal, price_kurus AS priceKurus
      FROM products
      WHERE weight_mg IS NOT NULL AND purity_millesimal IS NOT NULL AND additional_millesimal IS NOT NULL
    `);
    let updated = 0;

    for (const row of rows) {
      const result = evaluatePrice({
        weightMilligrams: row.weightMilligrams,
        purityMillesimal: row.purityMillesimal,
        additionalMillesimal: row.additionalMillesimal,
        publishedPriceKurus: row.priceKurus ?? undefined,
        recenter,
        quoteKurusPerGram,
        marginBasisPoints: marginFor(row.profitMode, customMargin, row.marginBp),
      });
      if (result.priceKurus === row.priceKurus) continue;
      await db.run("UPDATE products SET price_kurus = ? WHERE id = ?", result.priceKurus, row.id);
      await db.run(`
        INSERT INTO price_history (product_id, previous_price_kurus, price_kurus, rate_kurus, observed_at, reason)
        VALUES (?, ?, ?, ?, ?, ?)
      `, row.id, row.priceKurus, result.priceKurus, quoteKurusPerGram, observedAt, result.action);
      updated += 1;
    }

    return { status: "checked", updated };
  }));
}

export function getCustomMargin() {
  return withCatalog(readCustomMargin);
}

/** Saves the markup of the gram gold and coin groups and moves their prices to the new target at once. */
export function saveCustomMargin(marginBasisPoints: number) {
  return withCatalog((db) => db.transaction(async (db) => {
    await db.run(`
      INSERT INTO price_settings (id, custom_margin_bp) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET custom_margin_bp = excluded.custom_margin_bp
    `, marginBasisPoints);
    const quote = await db.get<{ rate_kurus: number }>("SELECT rate_kurus FROM quote_state WHERE id = 1");
    if (!quote) return 0;
    const rows = await db.all<PriceRow>(`
      SELECT id, category, profit_mode AS profitMode, margin_bp AS marginBp, weight_mg AS weightMilligrams, purity_millesimal AS purityMillesimal,
        additional_millesimal AS additionalMillesimal, price_kurus AS priceKurus
      FROM products
      WHERE profit_mode = 'percent' AND margin_bp IS NULL
        AND weight_mg IS NOT NULL AND purity_millesimal IS NOT NULL AND additional_millesimal IS NOT NULL
    `);
    const observedAt = new Date().toISOString();
    let updated = 0;
    for (const row of rows) {
      const { priceKurus } = evaluatePrice({ ...row, quoteKurusPerGram: quote.rate_kurus, marginBasisPoints });
      if (priceKurus === row.priceKurus) continue;
      await db.run("UPDATE products SET price_kurus = ? WHERE id = ?", priceKurus, row.id);
      await db.run(`
        INSERT INTO price_history (product_id, previous_price_kurus, price_kurus, rate_kurus, observed_at, reason)
        VALUES (?, ?, ?, ?, ?, 'margin')
      `, row.id, row.priceKurus, priceKurus, quote.rate_kurus, observedAt);
      updated += 1;
    }
    return updated;
  }));
}

const adminProductFields = `${publicProductFields}, published, revision,
  additional_millesimal AS additionalMillesimal, profit_mode AS profitMode, margin_bp AS marginBp, rowid AS addedOrder`;

export type AdminProduct = CatalogProduct & {
  published: number;
  revision: number;
  additionalMillesimal: number | null;
  profitMode: ProfitMode;
  /** The product's own percentage in basis points; null follows the shop-wide rate. */
  marginBp: number | null;
  /** Grows with every added product; used to sort by newest or oldest. */
  addedOrder: number;
};

export function listAdminProducts() {
  return withCatalog(async (db) => (await db.all(`SELECT ${adminProductFields} FROM products ORDER BY ${categoryOrder}, rowid`))
    .map((row) => readProduct<AdminProduct>(row)));
}

export function getAdminProduct(id: string) {
  return withCatalog((db) => readAdminProduct(db, id));
}

async function readAdminProduct(db: Db, id: string) {
  const row = await db.get(`SELECT ${adminProductFields} FROM products WHERE id = ?`, id);
  return row ? readProduct<AdminProduct>(row) : undefined;
}

export type ShopSettings = {
  whatsapp: string;
  address: string;
  website: string;
  phone: string;
  email: string;
  legalName: string;
  instagram: string;
};

export function getShopSettings(): Promise<ShopSettings> {
  return withCatalog(async (db) => {
    const row = await db.get<ShopSettings>(`
      SELECT whatsapp, address, website, phone, email, legal_name AS legalName, instagram
      FROM shop_settings WHERE id = 1
    `);
    return row ?? { whatsapp: "", address: "", website: "", phone: "", email: "", legalName: "", instagram: "" };
  });
}

export async function saveShopSettings(settings: ShopSettings) {
  await withCatalog((db) => db.run(`
    INSERT INTO shop_settings (id, whatsapp, address, website, phone, email, legal_name, instagram)
    VALUES (1, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET whatsapp = excluded.whatsapp, address = excluded.address,
      website = excluded.website, phone = excluded.phone, email = excluded.email,
      legal_name = excluded.legal_name, instagram = excluded.instagram
  `,
    settings.whatsapp, settings.address, settings.website, settings.phone,
    settings.email, settings.legalName, settings.instagram,
  ));
}

export const productPhotoLimit = 6;
export type UploadedPhoto = { full: Uint8Array; small: Uint8Array; type: "image/webp" };
type StoredImage = { bytes: Uint8Array; type: string };
type ProductChanges = {
  name: string;
  category: string;
  material: string;
  description: string;
  published: boolean;
  pricing: Pick<PriceRow, "weightMilligrams" | "purityMillesimal" | "additionalMillesimal"> | null;
  /** Kept as it was when left out; a new product starts with its group's default. */
  profitMode?: ProfitMode;
  /** Kept as it was when left out. */
  features?: string;
  /** The product's own percentage; null follows the shop-wide rate, left out keeps it as it was. */
  marginBp?: number | null;
  sale: { online: boolean; stock: number; withdrawalExempt: boolean };
  photos?: { add: UploadedPhoto[]; remove: number[]; cover: number | null };
};

export function saveCatalogProduct(id: string | undefined, revision: number, changes: ProductChanges) {
  return withCatalog((db) => db.transaction(async (db) => {
    const previous = id ? await readAdminProduct(db, id) : undefined;
    if (id && (!previous || previous.revision !== revision)) return undefined;

    const { pricing } = changes;
    const customMargin = await readCustomMargin(db);
    const profitMode = changes.profitMode ?? previous?.profitMode ?? defaultProfitMode(changes.category);
    const marginBp = changes.marginBp === undefined ? previous?.marginBp ?? null : changes.marginBp;
    const margin = marginFor(profitMode, customMargin, marginBp);
    const pricingChanged = (pricing?.weightMilligrams ?? null) !== (previous?.weightMilligrams ?? null)
      || (previous !== undefined && margin !== marginFor(previous.profitMode, customMargin, previous.marginBp))
      || (pricing?.purityMillesimal ?? null) !== (previous?.purityMillesimal ?? null)
      || (pricing?.additionalMillesimal ?? null) !== (previous?.additionalMillesimal ?? null);
    const quote = await db.get<{ rate_kurus: number; observed_at: string }>(
      "SELECT rate_kurus, observed_at FROM quote_state WHERE id = 1",
    );
    const price = pricingChanged
      ? pricing && quote ? evaluatePrice({ ...pricing, quoteKurusPerGram: quote.rate_kurus, marginBasisPoints: margin }).priceKurus : null
      : previous?.priceKurus ?? null;

    const productId = id ?? randomUUID();
    if (!previous) {
      await db.run(
        "INSERT INTO products (id, name, category, material, description) VALUES (?, ?, ?, ?, ?)",
        productId, changes.name, changes.category, changes.material, changes.description,
      );
    }
    await db.run(`
      UPDATE products SET name = ?, category = ?, material = ?, description = ?, published = ?,
        weight_mg = ?, purity_millesimal = ?, additional_millesimal = ?, price_kurus = ?,
        online_sale = ?, stock = ?, withdrawal_exempt = ?, profit_mode = ?, features = ?, margin_bp = ?, revision = revision + 1
      WHERE id = ?
    `,
      changes.name, changes.category, changes.material, changes.description, Number(changes.published),
      pricing?.weightMilligrams ?? null, pricing?.purityMillesimal ?? null,
      pricing?.additionalMillesimal ?? null, price, Number(changes.sale.online), changes.sale.stock,
      Number(changes.sale.withdrawalExempt), profitMode, changes.features ?? previous?.features ?? "", marginBp, productId,
    );
    if (changes.photos) await saveProductPhotos(db, productId, previous?.photoIds ?? [], changes.photos);
    if (quote && price !== null && price !== (previous?.priceKurus ?? null)) {
      await db.run(`
        INSERT INTO price_history (product_id, previous_price_kurus, price_kurus, rate_kurus, observed_at, reason)
        VALUES (?, ?, ?, ?, ?, 'panel')
      `, productId, previous?.priceKurus ?? null, price, quote.rate_kurus, new Date().toISOString());
    }
    return productId;
  }));
}

async function saveProductPhotos(db: Db, productId: string, current: number[], changes: NonNullable<ProductChanges["photos"]>) {
  const kept = current.filter((id) => !changes.remove.includes(id));
  if (kept.length + changes.add.length > productPhotoLimit) throw new RangeError("Fotoğraf sayısı");
  for (const id of current) {
    if (!kept.includes(id)) await db.run("DELETE FROM product_photos WHERE id = ? AND product_id = ?", id, productId);
  }
  const added: number[] = [];
  for (const photo of changes.add) {
    const { lastInsertRowid } = await db.run(
      "INSERT INTO product_photos (product_id, position, full, small, type) VALUES (?, 0, ?, ?, ?)",
      productId, photo.full, photo.small, photo.type,
    );
    added.push(lastInsertRowid);
  }
  const order = [...kept, ...added];
  if (changes.cover !== null && order.includes(changes.cover)) {
    order.splice(order.indexOf(changes.cover), 1);
    order.unshift(changes.cover);
  }
  for (const [position, id] of order.entries()) {
    await db.run("UPDATE product_photos SET position = ? WHERE id = ?", position, id);
  }
}

export function getProductPhoto(id: string, { photoId, small, includeDraft }: {
  photoId: number | null; small: boolean; includeDraft: boolean;
}) {
  return withCatalog((db) => db.get<StoredImage & { published: number }>(`
    SELECT ${small ? "photo.small" : "photo.full"} AS bytes, photo.type, products.published
    FROM product_photos AS photo JOIN products ON products.id = photo.product_id
    WHERE products.id = ? AND (? IS NULL OR photo.id = ?) AND (products.published = 1 OR ? = 1)
    ORDER BY photo.position LIMIT 1
  `, id, photoId, photoId, Number(includeDraft)));
}

export async function setProductPublished(id: string, published: boolean) {
  await withCatalog((db) => db.run("UPDATE products SET published = ?, revision = revision + 1 WHERE id = ?", Number(published), id));
}

/** Sets the stock, or moves it by delta within 0–limit. Returns the new stock, or undefined for an unknown product. */
export function updateProductStock(id: string, change: { set: number } | { delta: number }, limit: number) {
  return withCatalog(async (db) => {
    const { changes } = "set" in change
      ? await db.run("UPDATE products SET stock = ?, revision = revision + 1 WHERE id = ?", change.set, id)
      : await db.run("UPDATE products SET stock = MAX(0, MIN(?, stock + ?)), revision = revision + 1 WHERE id = ?", limit, change.delta, id);
    if (!changes) return undefined;
    return (await db.get<{ stock: number }>("SELECT stock FROM products WHERE id = ?", id))?.stock;
  });
}

/** A product that is, or may still be, on sale in ikas must be taken off sale and synced first. */
export async function deleteCatalogProduct(id: string) {
  return withCatalog((db) => db.transaction(async (db) => {
    const listed = await db.get(`
      SELECT 1 FROM products LEFT JOIN ikas_links ON ikas_links.product_id = products.id
      WHERE products.id = ? AND (products.online_sale = 1 OR ikas_links.synced_for_sale = 1)
    `, id);
    if (listed) return "listed" as const;
    await db.run("DELETE FROM ikas_links WHERE product_id = ?", id);
    await db.run("DELETE FROM product_photos WHERE product_id = ?", id);
    await db.run("DELETE FROM price_history WHERE product_id = ?", id);
    await db.run("DELETE FROM products WHERE id = ?", id);
    return "deleted" as const;
  }));
}

async function writeBestSellers(db: Db, ids: string[]) {
  await db.run("UPDATE products SET best_seller_rank = NULL");
  for (const [index, id] of ids.entries()) await db.run("UPDATE products SET best_seller_rank = ? WHERE id = ?", index, id);
}

export async function changeBestSeller(id: string, change: "add" | "remove" | "up" | "down") {
  await withCatalog((db) => db.transaction(async (db) => {
    const ids = (await db.all<{ id: string }>("SELECT id FROM products WHERE best_seller_rank IS NOT NULL ORDER BY best_seller_rank"))
      .map((row) => row.id);
    const at = ids.indexOf(id);
    if (change === "add" && at < 0) ids.push(id);
    else if (at < 0) return;
    else if (change === "remove") ids.splice(at, 1);
    else if (change === "up" || change === "down") {
      const to = Math.min(ids.length - 1, Math.max(0, at + (change === "up" ? -1 : 1)));
      ids.splice(at, 1);
      ids.splice(to, 0, id);
    }
    await writeBestSellers(db, ids);
  }));
}

export function getSiteContent(): Promise<SiteContent> {
  return withCatalog(async (db) => {
    const rows = await db.all<{ key: string; value: string }>("SELECT key, value FROM site_content");
    const saved = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value)]));
    const section = <K extends keyof SiteContent>(key: K): SiteContent[K] => ({ ...defaultSiteContent[key], ...saved[key] });
    return {
      campaign: section("campaign"), hero: section("hero"),
      bestSellers: section("bestSellers"), assistant: section("assistant"),
    };
  });
}

export async function saveSiteContent<K extends keyof SiteContent>(key: K, value: SiteContent[K]) {
  await withCatalog((db) => db.run(`
    INSERT INTO site_content (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `, key, JSON.stringify(value)));
}

export async function saveSiteImage(image: StoredImage) {
  return withCatalog(async (db) =>
    (await db.run("INSERT INTO site_images (bytes, type) VALUES (?, ?)", image.bytes, image.type)).lastInsertRowid);
}

export async function deleteSiteImage(id: number) {
  await withCatalog((db) => db.run("DELETE FROM site_images WHERE id = ?", id));
}

export function getSiteImage(id: number) {
  return withCatalog((db) => db.get<StoredImage>("SELECT bytes, type FROM site_images WHERE id = ?", id));
}

const requestDays = 30;

function dropOldRequests(db: Db) {
  return db.run("DELETE FROM requests WHERE created_at < ?", new Date(Date.now() - requestDays * 86_400_000).toISOString());
}

export function saveRequest(name: string, productId: string, productName: string) {
  return withCatalog(async (db) => {
    await dropOldRequests(db);
    return (await db.run(
      "INSERT INTO requests (name, product_id, product_name, created_at, notice) VALUES (?, ?, ?, ?, 'pending')",
      name, productId, productName, new Date().toISOString(),
    )).lastInsertRowid;
  });
}

export async function finishRequest(id: number, notice: string) {
  await withCatalog((db) => db.run("UPDATE requests SET notice = ? WHERE id = ?", notice, id));
}

export type ProductRequest = { id: number; name: string; productId: string; productName: string; createdAt: string; notice: string };

export function listRequests() {
  return withCatalog(async (db) => {
    await dropOldRequests(db);
    return db.all<ProductRequest>(`
      SELECT id, name, product_id AS productId, product_name AS productName, created_at AS createdAt, notice
      FROM requests ORDER BY id DESC
    `);
  });
}

export async function deleteRequest(id: number) {
  await withCatalog((db) => db.run("DELETE FROM requests WHERE id = ?", id));
}

export function listPriceChanges(limit: number) {
  return withCatalog((db) => db.all<{
    id: number; name: string; previousKurus: number | null; priceKurus: number; observedAt: string; reason: string;
  }>(`
    SELECT price_history.id, products.name, previous_price_kurus AS previousKurus, price_history.price_kurus AS priceKurus,
      observed_at AS observedAt, reason
    FROM price_history JOIN products ON products.id = price_history.product_id ORDER BY price_history.id DESC LIMIT ?
  `, limit));
}

export async function savePanelSession(tokenHash: string, expiresAt: number) {
  await withCatalog((db) => db.transaction(async (db) => {
    await db.run("DELETE FROM panel_sessions WHERE expires_at <= ?", Date.now());
    await db.run("INSERT INTO panel_sessions (token_hash, expires_at) VALUES (?, ?)", tokenHash, expiresAt);
  }));
}

export function hasPanelSession(tokenHash: string) {
  return withCatalog(async (db) => Boolean(
    await db.get("SELECT 1 FROM panel_sessions WHERE token_hash = ? AND expires_at > ?", tokenHash, Date.now()),
  ));
}

export async function deletePanelSession(tokenHash: string) {
  await withCatalog((db) => db.run("DELETE FROM panel_sessions WHERE token_hash = ?", tokenHash));
}


async function writeQuoteCheck(db: Db, startedAt: string, succeeded: boolean) {
  await db.run(`
    INSERT INTO quote_check (id, started_at, succeeded) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET started_at = excluded.started_at, succeeded = excluded.succeeded
    WHERE excluded.started_at >= quote_check.started_at
  `, startedAt, Number(succeeded));
}

export async function recordQuoteFailure(startedAt: string) {
  await withCatalog((db) => writeQuoteCheck(db, startedAt, false));
}

export function getQuoteStatus() {
  return withCatalog(async (db) => ({
    quote: await db.get<{ rateKurus: number; observedAt: string }>(
      "SELECT rate_kurus AS rateKurus, observed_at AS observedAt FROM quote_state WHERE id = 1",
    ),
    lastCheck: await db.get<{ startedAt: string; succeeded: number }>(
      "SELECT started_at AS startedAt, succeeded FROM quote_check WHERE id = 1",
    ),
  }));
}

/**
 * Counts this sign-in attempt before the password is checked, and forgets older ones.
 * Counting and writing are one statement, so parallel requests cannot all see a free slot.
 * False once the limit is reached.
 */
export function reserveLoginAttempt(key: string, since: number, limit: number) {
  return withCatalog(async (db) => {
    await db.run("DELETE FROM login_failures WHERE at < ?", since);
    const { changes } = await db.run(
      "INSERT INTO login_failures (key, at) SELECT ?, ? WHERE (SELECT count(*) FROM login_failures WHERE key = ? AND at >= ?) < ?",
      key, Date.now(), key, since, limit,
    );
    return changes === 1;
  });
}

export async function clearLoginFailures(key: string) {
  await withCatalog((db) => db.run("DELETE FROM login_failures WHERE key = ?", key));
}

/** A product the sync engine looks at: on sale now, or still on sale in ikas from an earlier sync. */
export type IkasCandidate = {
  id: string; name: string; description: string; category: string;
  published: number; onlineSale: number; stock: number; priceKurus: number | null;
  ikasProductId: string | null; ikasVariantId: string | null;
  syncedName: string | null; syncedPriceKurus: number | null; syncedStock: number | null;
  syncedForSale: number | null; error: string | null;
};

export function listIkasCandidates() {
  return withCatalog((db) => db.all<IkasCandidate>(`
    SELECT products.id, name, description, category, published, online_sale AS onlineSale, stock,
      price_kurus AS priceKurus, ikas_product_id AS ikasProductId, ikas_variant_id AS ikasVariantId,
      synced_name AS syncedName, synced_price_kurus AS syncedPriceKurus, synced_stock AS syncedStock,
      synced_for_sale AS syncedForSale, error
    FROM products LEFT JOIN ikas_links ON ikas_links.product_id = products.id
    WHERE products.online_sale = 1 OR ikas_links.synced_for_sale = 1
    ORDER BY ${categoryOrder}, products.rowid
  `));
}

export type IkasSent = {
  ikasProductId: string; ikasVariantId: string; storefrontUrl: string | null;
  name: string; priceKurus: number | null; stock: number; forSale: boolean; at: string;
};

export async function saveIkasSent(productId: string, sent: IkasSent) {
  await withCatalog((db) => db.run(`
    INSERT INTO ikas_links (product_id, ikas_product_id, ikas_variant_id, storefront_url, synced_name,
      synced_price_kurus, synced_stock, synced_for_sale, synced_at, error)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    ON CONFLICT(product_id) DO UPDATE SET ikas_product_id = excluded.ikas_product_id,
      ikas_variant_id = excluded.ikas_variant_id, storefront_url = excluded.storefront_url,
      synced_name = excluded.synced_name, synced_price_kurus = excluded.synced_price_kurus,
      synced_stock = excluded.synced_stock, synced_for_sale = excluded.synced_for_sale,
      synced_at = excluded.synced_at, error = NULL
  `, productId, sent.ikasProductId, sent.ikasVariantId, sent.storefrontUrl, sent.name,
    sent.priceKurus, sent.stock, Number(sent.forSale), sent.at));
}

/** Keeps what ikas last received, so the storefront keeps comparing against the real ikas price. */
export async function saveIkasError(productId: string, error: string) {
  await withCatalog((db) => db.run(`
    INSERT INTO ikas_links (product_id, error) VALUES (?, ?)
    ON CONFLICT(product_id) DO UPDATE SET error = excluded.error
  `, productId, error.slice(0, 300)));
}

const ikasRunsKept = 200;

export async function recordIkasRun(run: { startedAt: string; mode: string; reason: string; sent: number; failed: number }) {
  await withCatalog(async (db) => {
    await db.run("INSERT INTO ikas_sync_runs (started_at, mode, reason, sent, failed) VALUES (?, ?, ?, ?, ?)",
      run.startedAt, run.mode, run.reason, run.sent, run.failed);
    await db.run("DELETE FROM ikas_sync_runs WHERE id <= (SELECT max(id) FROM ikas_sync_runs) - ?", ikasRunsKept);
  });
}

export function listIkasRuns(limit: number) {
  return withCatalog((db) => db.all<{ id: number; startedAt: string; mode: string; reason: string; sent: number; failed: number }>(`
    SELECT id, started_at AS startedAt, mode, reason, sent, failed FROM ikas_sync_runs ORDER BY id DESC LIMIT ?
  `, limit));
}

export function listIkasLinks() {
  return withCatalog((db) => db.all<{ productId: string; syncedAt: string | null }>(
    "SELECT product_id AS productId, synced_at AS syncedAt FROM ikas_links",
  ));
}
