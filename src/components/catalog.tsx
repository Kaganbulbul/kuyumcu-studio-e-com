import Link from "next/link";
import type { CatalogProduct } from "@/lib/catalog-store";
import { catalogHref, matchesCatalogQuery } from "@/lib/catalog-filter";
import { formatPrice } from "@/lib/format-price";
import { formatSpecs } from "@/lib/format-specs";
import { SpecText } from "./spec-text";
import { clockIconPath } from "@/lib/shop-links";
import { productWhatsApp } from "@/lib/whatsapp";
import { purchaseState, restockNote } from "@/lib/purchase";
import { productPhotoUrl } from "@/lib/photo-url";
import { CategoryTabs } from "./category-tabs";
import { ProductFrames } from "./product-frames";
import { ProductImage } from "./product-image";
import styles from "./storefront.module.css";

type ContactSettings = { whatsapp: string; website: string };

const priceTime = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export function Catalog({ products, categories, whatsapp, website, category, query, updatedAt }: ContactSettings & {
  products: CatalogProduct[];
  categories: string[];
  category: string;
  query: string;
  updatedAt?: string;
}) {
  const visible = products.filter((product) =>
    (!category || product.category === category) &&
    matchesCatalogQuery([product.name, product.category, product.material, product.description], query),
  );

  return (
    <section id="koleksiyon" className={styles.collection} aria-labelledby="collection-title">
      <div className={styles.collectionInner}>
        <div className={styles.collectionTop}>
          <div className={styles.collectionHeading}>
            <h2 id="collection-title">Koleksiyon</h2>
            {updatedAt && <PriceTime value={updatedAt} />}
          </div>
          <form className={styles.search} action="/#koleksiyon" method="get" role="search" aria-label="Katalog">
            {category && <input type="hidden" name="kategori" value={category} />}
            <label className={styles.srOnly} htmlFor="catalog-search">Koleksiyonda ara</label>
            <input id="catalog-search" type="search" name="q" defaultValue={query} maxLength={80} placeholder="Ürün veya malzeme ara" />
            <button type="submit">Ara</button>
          </form>
        </div>
        <CategoryTabs categories={categories} category={category} query={query} />
        <div className={styles.results}>
          <p>{visible.length} ürün{query && ` · “${query}”`}</p>
          {(category || query) && <Link href={catalogHref()}>Filtreleri temizle</Link>}
        </div>
        {visible.length ? <ProductGrid key={`${category}/${query}`} products={visible} whatsapp={whatsapp} website={website} /> : (
          <div className={styles.empty}>
            <p>{query ? "Aramana uygun ürün bulunamadı." : "Bu kategoride henüz yayımlanmış ürün yok."}</p>
            <p className={styles.suggestionTitle}>Bunlara göz atabilirsin:</p>
            <ul className={styles.suggestions}>
              {categories.filter((name) => name !== category && products.some((product) => product.category === name)).slice(0, 6).map((name) => (
                <li key={name}><Link href={catalogHref(name)}>{name}</Link></li>
              ))}
              <li><Link href={catalogHref()}>Tüm ürünler</Link></li>
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/** When prices were last refreshed, so visitors can tell they are current. */
export function PriceTime({ value }: { value: string }) {
  return (
    <p className={styles.priceTime} title="Fiyatların son güncellenme saati">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={clockIconPath} /></svg>
      <span className={styles.srOnly}>Fiyatların son güncellenme saati:</span>
      <time dateTime={value}>{priceTime.format(new Date(value))}</time>
    </p>
  );
}

export function ProductGrid(props: ContactSettings & { products: CatalogProduct[]; prefetchCount?: number }) {
  return <div className={styles.products}><ProductCards {...props} /></div>;
}

export function ProductCards({ products, whatsapp, website, prefetchCount = 2 }: ContactSettings & {
  products: CatalogProduct[];
  prefetchCount?: number;
}) {
  return (
    <>
      {products.map((product, index) => {
        const detail = `/urun/${product.id}`;
        const specs = formatSpecs(product);
        const contact = productWhatsApp(whatsapp, website, product.id, product.name);
        const sale = purchaseState(product);
        const ask = contact ? (
          <a className={styles.productAction} href={contact} aria-label={`WhatsApp’tan sor: ${product.name}`}>WhatsApp’tan sor</a>
        ) : <Link className={styles.productAction} href={detail} prefetch={false}>Ürünü incele</Link>;
        return (
          <article className={styles.product} key={product.id}>
            <Link href={detail} prefetch={index < prefetchCount} className={styles.productImage} aria-label={`${product.name} ürününü incele`}>
              <ProductFrames extra={product.photoIds.slice(1, 4).map((photo) => productPhotoUrl(product.id, photo, true))}>
                <ProductImage {...product} />
              </ProductFrames>
            </Link>
            <div className={styles.productContent}>
              <p>{product.category}{product.material && ` · ${product.material}`}</p>
              <h3><Link href={detail} prefetch={false}>{product.name}</Link></h3>
              {specs && <p className={styles.productSpecs}><SpecText text={specs} /></p>}
              <p className={styles.productPrice}>{product.priceKurus === null ? "Fiyat sorunuz." : formatPrice(product.priceKurus)}</p>
              {sale === "sold-out"
                ? <p className={`${styles.inStock} ${styles.outOfStock}`}><span className={styles.inStockDot} aria-hidden="true" />Stokta yok</p>
                : <p className={styles.inStock}><span className={styles.inStockDot} aria-hidden="true" />Stokta</p>}
              {sale === "ready" || sale === "waiting" ? (
                <div className={styles.productActions}>
                  <Link className={styles.productBuy} href={`/satin-al/${product.id}`} prefetch={false} aria-label={`Satın al: ${product.name}`}>Satın al</Link>
                  {ask}
                </div>
              ) : sale === "sold-out" ? (
                <div className={styles.productActions}>
                  <p className={styles.productRestock}>{restockNote}</p>
                  {ask}
                </div>
              ) : <div className={styles.productActions}>{ask}</div>}
            </div>
          </article>
        );
      })}
    </>
  );
}
