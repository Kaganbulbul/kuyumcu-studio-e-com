// Online sale in test mode: what reaches ikas, and when the storefront lets a customer buy.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const testDirectory = mkdtempSync(join(tmpdir(), "kuyumcu-ikas-"));
process.env.KUYUMCU_DB_PATH = join(testDirectory, "catalog.sqlite");
delete process.env.TURSO_DATABASE_URL;

const store = await import("../src/lib/catalog-store.ts");
const { syncIkas, setIkasConnection, ikasConnection } = await import("../src/lib/ikas-sync.ts");
const { purchaseState } = await import("../src/lib/purchase.ts");

async function setSale(id: string, online: boolean, stock: number, published = true) {
  const product = await store.getAdminProduct(id);
  assert.ok(product, id);
  const { weightMilligrams, purityMillesimal, additionalMillesimal } = product;
  const saved = await store.saveCatalogProduct(id, product.revision, {
    name: product.name, category: product.category, material: product.material, description: product.description,
    published,
    pricing: weightMilligrams === null || purityMillesimal === null || additionalMillesimal === null
      ? null : { weightMilligrams, purityMillesimal, additionalMillesimal },
    sale: { online, stock, withdrawalExempt: false },
  });
  assert.equal(saved, id);
}
const read = async (id: string) => {
  const product = await store.getAdminProduct(id);
  assert.ok(product, id);
  return product;
};

try {
  assert.equal(ikasConnection().mode, "test");
  await store.applyCatalogQuote(610000, "2026-12-05T09:00:00.000Z");
  const id = "burma-bilezik";

  // Not on sale: nothing goes to ikas, WhatsApp only.
  assert.equal(purchaseState(await read(id)), "off");
  assert.deepEqual(await syncIkas("test"), { sent: 0, failed: 0 });

  // On sale: waits until ikas holds the price, then is ready.
  await setSale(id, true, 2);
  assert.equal(purchaseState(await read(id)), "waiting");
  assert.deepEqual(await syncIkas("test"), { sent: 1, failed: 0 });
  let product = await read(id);
  assert.equal(purchaseState(product), "ready");
  assert.equal(product.ikasPriceKurus, product.priceKurus);
  assert.equal(product.ikasListed, 1);
  assert.equal(product.ikasUrl, null, "test mode never points at a real ikas page");
  // Nothing changed, nothing sent again.
  assert.deepEqual(await syncIkas("test"), { sent: 0, failed: 0 });

  // A large quote move changes the price: the old ikas price blocks buying until the next sync.
  const before = product.priceKurus;
  await store.applyCatalogQuote(640000, "2026-12-05T09:01:00.000Z");
  product = await read(id);
  assert.notEqual(product.priceKurus, before);
  assert.equal(purchaseState(product), "waiting");
  assert.equal((await syncIkas("Kur değişti")).sent, 1);
  product = await read(id);
  assert.equal(purchaseState(product), "ready");
  assert.equal(product.ikasPriceKurus, product.priceKurus);

  // ikas unreachable: the last price ikas really holds is kept, the error is shown, buying waits.
  const heldByIkas = product.ikasPriceKurus;
  setIkasConnection({ mode: "test", save: async () => { throw new Error("ikas yanıt vermedi"); } });
  await store.applyCatalogQuote(600000, "2026-12-05T09:02:00.000Z");
  assert.deepEqual(await syncIkas("test"), { sent: 0, failed: 1 });
  product = await read(id);
  assert.equal(product.ikasPriceKurus, heldByIkas);
  assert.equal(product.ikasError, "ikas yanıt vermedi");
  assert.equal(purchaseState(product), "waiting");
  setIkasConnection(undefined);
  assert.equal((await syncIkas("test")).sent, 1);
  product = await read(id);
  assert.equal(product.ikasError, null);
  assert.equal(purchaseState(product), "ready");

  // Stock: zero is sold out and reaches ikas.
  await setSale(id, true, 0);
  assert.equal((await syncIkas("test")).sent, 1);
  assert.equal(purchaseState(await read(id)), "sold-out");

  // A draft is taken off sale in ikas.
  await setSale(id, true, 1, false);
  assert.equal((await syncIkas("test")).sent, 1);
  assert.equal((await read(id)).ikasListed, 0);
  assert.equal(await store.getCatalogProduct(id), undefined, "drafts stay off the storefront");

  // Deleting waits until the product is off sale in ikas.
  await setSale(id, true, 1);
  await syncIkas("test");
  assert.equal(await store.deleteCatalogProduct(id), "listed");
  await setSale(id, false, 1);
  assert.equal(await store.deleteCatalogProduct(id), "listed", "still on sale in ikas until synced");
  assert.equal((await syncIkas("test")).sent, 1);
  assert.equal(await store.deleteCatalogProduct(id), "deleted");

  const runs = await store.listIkasRuns(50);
  assert.ok(runs.length >= 6);
  assert.ok(runs.every((run) => run.mode === "test"));
  console.log("ikas deneme modu testleri geçti.");
} finally {
  rmSync(testDirectory, { recursive: true, force: true });
}
