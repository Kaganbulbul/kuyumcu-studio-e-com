import type { Metadata } from "next";
import Link from "next/link";
import styles from "@/components/storefront.module.css";
import { store } from "@/lib/catalog";
import { catalogHref } from "@/lib/catalog-filter";

export const metadata: Metadata = { title: "Sayfa bulunamadı", robots: { index: false, follow: true } };

// Next.js sends this page's payload with every route, so it reads no data: no database
// queries on each request, and no storefront scripts on the panel.
export default function NotFound() {
  return (
    <div className={`${styles.preview} ${styles.storefront}`}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <span />
          <Link className={styles.wordmark} href="/" aria-label={`${store.fullName} ana sayfa`}>
            {store.name.toLocaleUpperCase("tr-TR")}<span>{store.subtitle.toLocaleUpperCase("tr-TR")}</span>
          </Link>
          <Link className={styles.headerAction} href="/#iletisim">Bize ulaşın</Link>
        </div>
      </header>
      <main id="icerik" className={styles.checkout}>
        <h1>Aradığın sayfa bulunamadı</h1>
        <p>Bağlantı eski olabilir ya da ürün artık vitrinde değil. Koleksiyona göz atabilir veya bize sorabilirsin.</p>
        <div className={styles.buyActions}>
          <Link className={styles.primary} href={catalogHref()}>Koleksiyona git</Link>
          <Link className={styles.outline} href="/sss">Sık sorulan sorular</Link>
        </div>
      </main>
    </div>
  );
}
