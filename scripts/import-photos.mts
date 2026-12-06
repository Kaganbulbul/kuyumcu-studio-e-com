// Yerel klasördeki fotoğrafları ürünlere yükler: <ürün-kimliği>-<sıra>.webp|jpg|png
// İsteğe bağlı urunler.json, ürün metinlerini de günceller: { "kimlik": { "name": "…" } }
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { getAdminProduct, saveCatalogProduct } from "../src/lib/catalog-store.ts";
import { prepareProductPhoto } from "../src/lib/photo-upload.ts";

const folder = resolve(process.argv[2] ?? ".data/photos");
const groups = new Map<string, { order: number; file: string }[]>();
for (const file of readdirSync(folder)) {
  const match = file.match(/^([a-z0-9-]+)-(\d+)\.(?:webp|jpe?g|png)$/);
  if (!match) continue;
  groups.set(match[1], [...groups.get(match[1]) ?? [], { order: Number(match[2]), file }]);
}
const textFile = join(folder, "urunler.json");
const texts: Record<string, Partial<Record<"name" | "material" | "description", string>>> =
  existsSync(textFile) ? JSON.parse(readFileSync(textFile, "utf8")) : {};

for (const [id, files] of groups) {
  const product = await getAdminProduct(id);
  if (!product) {
    console.warn(`${id}: ürün bulunamadı, atlandı.`);
    continue;
  }
  const add = [];
  for (const { file } of files.sort((a, b) => a.order - b.order)) add.push(await prepareProductPhoto(readFileSync(join(folder, file))));
  const { weightMilligrams, purityMillesimal, additionalMillesimal } = product;
  await saveCatalogProduct(id, product.revision, {
    name: product.name, category: product.category, material: product.material, description: product.description,
    ...texts[id],
    published: Boolean(product.published),
    pricing: weightMilligrams === null || purityMillesimal === null || additionalMillesimal === null
      ? null : { weightMilligrams, purityMillesimal, additionalMillesimal },
    photos: { add, remove: product.photoIds, cover: null },
    sale: { online: Boolean(product.onlineSale), stock: product.stock, withdrawalExempt: Boolean(product.withdrawalExempt) },
  });
  console.log(`${id}: ${add.length} fotoğraf`);
}
