import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { keepPricesFresh } from "@/lib/quote-refresh";
import { ProductGrid } from "@/components/catalog";
import { ProductGallery } from "@/components/product-gallery";
import { PriceRefresher } from "@/components/price-refresher";
import { ProductImage } from "@/components/product-image";
import { StorefrontFrame } from "@/components/storefront-frame";
import styles from "@/components/storefront.module.css";
import { catalogHref } from "@/lib/catalog-filter";
import { getCatalogProduct, getShopSettings, listRelatedProducts } from "@/lib/catalog-store";
import { formatPrice } from "@/lib/format-price";
import { formatSpecs } from "@/lib/format-specs";
import { SpecText } from "@/components/spec-text";
import { ProductDetails } from "@/components/product-details";
import { productPhotoUrl } from "@/lib/photo-url";
import { productWhatsApp } from "@/lib/whatsapp";
import { isLowStock, purchaseState, restockNote } from "@/lib/purchase";
import { store } from "@/lib/catalog";
import { sharePreview } from "@/lib/seo";
import { withdrawalExemptNote } from "@/lib/legal";

export async function generateMetadata({ params }: PageProps<"/urun/[id]">): Promise<Metadata> {
  const { id } = await params;
  const product = await getCatalogProduct(id);
  if (!product) return {};
  const path = `/urun/${encodeURIComponent(product.id)}`;
  // Prices move with the gold rate, so they stay out of descriptions that search engines keep for days.
  const description = [product.material, formatSpecs(product), product.description].filter(Boolean).join(". ").slice(0, 160);
  const preview = sharePreview(product.name, description, product.hasPhoto ? `/paylasim-gorseli?urun=${encodeURIComponent(product.id)}` : undefined);
  return {
    title: `${product.name} · ${store.fullName}`,
    description,
    alternates: { canonical: path },
    ...preview,
    openGraph: { ...preview.openGraph, url: path },
  };
}

export default async function ProductPage({ params }: PageProps<"/urun/[id]">) {
  const { id } = await params;
  await connection();
  await keepPricesFresh();
  const product = await getCatalogProduct(id);
  if (!product) notFound();

  const settings = await getShopSettings();
  const { whatsapp, website } = settings;
  const contact = productWhatsApp(whatsapp, website, product.id, product.name);
  const specs = formatSpecs(product);
  const price = product.priceKurus === null ? "Fiyat bilgisi için mağazaya danış." : formatPrice(product.priceKurus);
  const photos = product.photoIds.map((photo) => ({
    full: productPhotoUrl(product.id, photo),
    mobile: productPhotoUrl(product.id, photo, "mobile"),
    small: productPhotoUrl(product.id, photo, true),
  }));
  const related = await listRelatedProducts(product.id, product.category);
  const sale = purchaseState(product);
  // WhatsApp is the main action unless the product can be bought online.
  const askClass = sale === "ready" || sale === "waiting" ? styles.outline : styles.primary;
  const ask = contact ? <a className={askClass} href={contact}>WhatsApp’tan sor</a>
    : <Link className={askClass} href="/#iletisim">Mağaza iletişimi</Link>;

  return (
    <StorefrontFrame settings={settings} productId={product.id}>
      <PriceRefresher />
      <main id="icerik">
        <section className={`${styles.productHero} ${photos.length ? styles.productHeroPhotos : ""}`} aria-label={`${product.name} fotoğrafı`}>
          {photos.length ? <ProductGallery name={product.name} photos={photos} /> : (
            <>
              <div className={styles.productBackdrop} aria-hidden="true"><ProductImage {...product} decorative /></div>
              <div className={styles.productPhoto}><ProductImage {...product} large /></div>
            </>
          )}
          <a className={styles.scrollCue} href="#aciklama">
            Ürün açıklaması
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7" /></svg>
          </a>
        </section>
        <section id="aciklama" className={styles.productInfo}>
          <nav className={styles.breadcrumb} aria-label="Bulunduğun yer">
            <Link href={catalogHref()}>Koleksiyon</Link>
            <span aria-hidden="true">/</span>
            <Link href={catalogHref(product.category)}>{product.category}</Link>
          </nav>
          <div className={styles.detailText}>
            <h1>{product.name}</h1>
            {product.material && <p className={styles.detailMaterial}>{product.material}</p>}
            {specs && <p className={styles.detailSpecs}><SpecText text={specs} /></p>}
            <p className={styles.detailPrice}>
              {price}
            </p>
            {product.description && <p className={styles.detailDescription}>{product.description}</p>}
            {sale === "sold-out" && (
              <>
                <p className={`${styles.inStock} ${styles.inStockDetail} ${styles.outOfStock}`}>
                  <span className={styles.inStockDot} aria-hidden="true" />Stokta yok
                </p>
                <p className={styles.stockNote}>{restockNote}</p>
              </>
            )}
            {sale !== "sold-out" && (
              <p className={`${styles.inStock} ${styles.inStockDetail}`}>
                <span className={styles.inStockDot} aria-hidden="true" />Stokta
                {isLowStock(product) && <span className={styles.inStockLow}> · Son <strong>{product.stock}</strong> parça</span>}
              </p>
            )}
            {Boolean(product.withdrawalExempt) && (
              <p className={styles.exemptNote} role="note">{withdrawalExemptNote} <Link href="/iade-ve-teslimat">İade ve teslimat</Link></p>
            )}
            {sale === "ready" || sale === "waiting" ? (
              <div className={styles.buyActions}>
                <Link className={styles.primary} href={`/satin-al/${product.id}`} prefetch={false}>Satın al</Link>
                {ask}
              </div>
            ) : ask}
            <ProductDetails product={product} />
            <p className={styles.detailLegal}>Bize yazmadan önce <Link href="/kvkk">KVKK aydınlatma metnini</Link> okuyabilirsin.</p>
          </div>
        </section>
        {related.length > 0 && (
          <section className={styles.collection} aria-labelledby="related-title">
            <div className={styles.collectionInner}>
              <div className={styles.collectionTop}><h2 id="related-title">Aynı kategoriden</h2></div>
              <ProductGrid products={related} whatsapp={whatsapp} website={website} prefetchCount={0} />
            </div>
          </section>
        )}
      </main>
    </StorefrontFrame>
  );
}
