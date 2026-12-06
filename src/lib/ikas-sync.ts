import {
  listIkasCandidates, recordIkasRun, saveIkasError, saveIkasSent, type IkasCandidate, type IkasSent,
} from "./catalog-store.ts";

// Online sale runs through ikas: cart, payment and orders live there. This app keeps the
// catalog and the gold-linked prices and sends every change to ikas.
//
// Until the ikas Admin API connection is written and tested with the shop's own private app,
// only the test connection exists: it records what would be sent and never calls ikas.

export type IkasMode = "test" | "live";

export type IkasProductInput = {
  productId: string;
  name: string;
  description: string;
  category: string;
  priceKurus: number | null;
  stock: number;
  forSale: boolean;
  ikasProductId: string | null;
  ikasVariantId: string | null;
};

export type IkasConnection = {
  mode: IkasMode;
  save(input: IkasProductInput): Promise<{ ikasProductId: string; ikasVariantId: string; storefrontUrl: string | null }>;
};

const testConnection: IkasConnection = {
  mode: "test",
  async save(input) {
    return {
      ikasProductId: input.ikasProductId ?? `deneme-${input.productId}`,
      ikasVariantId: input.ikasVariantId ?? `deneme-${input.productId}-1`,
      storefrontUrl: null,
    };
  },
};

/** Whether the shop has added its ikas private app keys to the host. */
export function ikasKeysPresent() {
  return Boolean(process.env.IKAS_STORE && process.env.IKAS_CLIENT_ID && process.env.IKAS_CLIENT_SECRET);
}

let override: IkasConnection | undefined;

/** Tests replace the connection to simulate ikas failures. */
export function setIkasConnection(connection: IkasConnection | undefined) {
  override = connection;
}

export function ikasConnection(): IkasConnection {
  return override ?? testConnection;
}

/** What ikas should hold for this product right now. */
function desired(product: IkasCandidate): IkasProductInput {
  return {
    productId: product.id,
    name: product.name,
    description: product.description,
    category: product.category,
    priceKurus: product.priceKurus,
    stock: product.stock,
    forSale: Boolean(product.published && product.onlineSale && product.priceKurus !== null),
    ikasProductId: product.ikasProductId,
    ikasVariantId: product.ikasVariantId,
  };
}

function needsSync(product: IkasCandidate, input: IkasProductInput) {
  if (product.error !== null || product.ikasProductId === null) return true;
  if (Boolean(product.syncedForSale) !== input.forSale) return true;
  // A product off sale keeps its last ikas values; nothing else needs to reach ikas.
  if (!input.forSale) return false;
  return product.syncedName !== input.name || product.syncedPriceKurus !== input.priceKurus || product.syncedStock !== input.stock;
}

let running: Promise<{ sent: number; failed: number }> | undefined;
let again = false;

/**
 * Sends every changed product to ikas and records the run. Runs one at a time; a call during a
 * run schedules one more run afterwards, so the last change always reaches ikas.
 */
export function syncIkas(reason: string): Promise<{ sent: number; failed: number }> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let total = { sent: 0, failed: 0 };
    do {
      again = false;
      const result = await syncOnce(reason);
      total = { sent: total.sent + result.sent, failed: total.failed + result.failed };
    } while (again);
    return total;
  })().finally(() => { running = undefined; });
  return running;
}

async function syncOnce(reason: string) {
  const connection = ikasConnection();
  const startedAt = new Date().toISOString();
  let sent = 0;
  let failed = 0;
  for (const product of await listIkasCandidates()) {
    const input = desired(product);
    if (!needsSync(product, input)) continue;
    try {
      const saved = await connection.save(input);
      const record: IkasSent = {
        ...saved, name: input.name, priceKurus: input.priceKurus, stock: input.stock, forSale: input.forSale,
        at: new Date().toISOString(),
      };
      await saveIkasSent(product.id, record);
      sent += 1;
    } catch (error) {
      await saveIkasError(product.id, error instanceof Error ? error.message : "Bilinmeyen hata");
      failed += 1;
    }
  }
  if (sent || failed) await recordIkasRun({ startedAt, mode: connection.mode, reason, sent, failed });
  return { sent, failed };
}

/** Panel and price updates must not fail because ikas is unreachable; failures stay on each product. */
export async function syncIkasQuietly(reason: string) {
  try {
    await syncIkas(reason);
  } catch {
    // The products keep their previous ikas values and the panel lists them as waiting.
  }
}

const visitorSyncEveryMs = 60 * 1000;
let lastVisitorSync = 0;

/** Visitors can open the buy page as often as they like; ikas is asked at most once a minute for them. */
export async function syncIkasForVisitor(reason: string) {
  if (Date.now() - lastVisitorSync < visitorSyncEveryMs) return;
  lastVisitorSync = Date.now();
  await syncIkasQuietly(reason);
}
