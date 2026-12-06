import Link from "next/link";
import type { CatalogProduct } from "@/lib/catalog-store";
import { karats } from "@/lib/format-specs";
import styles from "./storefront.module.css";

const gramFormat = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 });

// Line icons, drawn on a 24px grid like the rest of the storefront.
const icons = {
  truck: "M3 6h11v9H3zM14 9h4l3 3v3h-7M7.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 18.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  shield: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4",
  seal: "M12 3l2.2 1.6 2.7-.2.8 2.6 2.2 1.6-.9 2.6.9 2.6-2.2 1.6-.8 2.6-2.7-.2L12 19.5l-2.2-1.6-2.7.2-.8-2.6-2.2-1.6.9-2.6-.9-2.6 2.2-1.6.8-2.6 2.7.2zM9.5 11.5l1.8 1.8 3.4-3.4",
  returns: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4",
} as const;

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

/** "Uzunluk: 2,3 cm" shows its label in bold; a line without a colon is plain text. */
function Feature({ line }: { line: string }) {
  const colon = line.indexOf(":");
  if (colon < 1 || colon > 40) return <li>{line}</li>;
  return <li><strong>{line.slice(0, colon + 1)}</strong>{line.slice(colon + 1)}</li>;
}

/**
 * Service badges, product details and delivery terms under the buy button.
 * Every promise here was confirmed by the shop; "14 gün iade" is left out for products with the withdrawal exception.
 */
export function ProductDetails({ product }: { product: CatalogProduct }) {
  const returnable = !product.withdrawalExempt;
  const purity = product.purityMillesimal;
  const lines = [
    purity !== null && `Altın ayarı: ${karats[purity] ? `${karats[purity]} ayar (${purity} milyem)` : `${purity} milyem`}`,
    product.weightMilligrams !== null && `Ağırlık: ${gramFormat.format(product.weightMilligrams / 1000)} gram`,
    `Kategori: ${product.category}`,
    ...product.features.split("\n").filter(Boolean),
    "Ürün üzerinde ayar damgası bulunur, sertifikasıyla gönderilir.",
  ].filter((line): line is string => Boolean(line));

  return (
    <>
      <ul className={styles.serviceBadges} aria-label="Hizmetler">
        <li><Icon path={icons.truck} />Ücretsiz kargo</li>
        <li><Icon path={icons.shield} />Sigortalı kargo</li>
        <li><Icon path={icons.seal} />Damgalı ve sertifikalı</li>
        {returnable && <li><Icon path={icons.returns} />14 gün iade</li>}
      </ul>
      <div className={styles.detailSections}>
        <details open>
          <summary>Ürün özellikleri</summary>
          <ul className={styles.featureList}>{lines.map((line, index) => <Feature key={index} line={line} />)}</ul>
        </details>
        <details>
          <summary>Teslimat ve iade</summary>
          <ul className={styles.featureList}>
            <li>Kargo ücretsizdir.</li>
            <li>Ürün size teslim edilene kadar mağazamızın sorumluluğunda ve kargo sigortası altındadır.</li>
            {returnable
              ? <li>Teslim aldığınız günden itibaren 14 gün içinde gerekçe göstermeden iade edebilirsiniz.</li>
              : <li>Fiyatı altın piyasasına bağlı olduğu için bu üründe cayma hakkı kullanılamaz.</li>}
            <li><Link href="/iade-ve-teslimat">İade ve teslimat koşulları</Link></li>
          </ul>
        </details>
      </div>
    </>
  );
}
