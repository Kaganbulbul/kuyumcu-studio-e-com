import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { keepPricesFresh } from "@/lib/quote-refresh";
import { BestSellersRail } from "@/components/best-sellers";
import { Catalog, ProductCards } from "@/components/catalog";
import { PriceRefresher } from "@/components/price-refresher";
import { ProductImage } from "@/components/product-image";
import { StorefrontFrame } from "@/components/storefront-frame";
import styles from "@/components/storefront.module.css";
import { catalogHref, readCatalogFilter } from "@/lib/catalog-filter";
import { getQuoteStatus, getShopSettings, getSiteContent, listBestSellers, listCatalogProducts, listCategories } from "@/lib/catalog-store";

// Category and search filters (?kategori=, ?q=) all point to the one home page.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home({ searchParams }: PageProps<"/">) {
  await connection();
  await keepPricesFresh();
  const categories = await listCategories();
  const filter = readCatalogFilter(await searchParams, categories);
  const { quote } = await getQuoteStatus();
  const settings = await getShopSettings();
  const products = await listCatalogProducts();
  const content = await getSiteContent();
  const { hero, bestSellers } = content;
  const favorites = bestSellers.active && !filter.category && !filter.query ? listBestSellers(products) : [];
  const featuredCategories = categories.map((name) => ({
    name, product: products.find((product) => product.category === name),
  }));

  return (
    <StorefrontFrame settings={settings} content={content}>
      <PriceRefresher />
      <main id="icerik">
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroVisual}>
            <Image
              src={hero.imageId === null ? "/tasarim/antrasit.webp" : `/vitrin-gorseli/${hero.imageId}`}
              alt={hero.imageId === null ? "Koyu taş üzerinde altın yüzükler" : hero.imageAlt}
              fill
              preload
              sizes="(max-width: 760px) calc(100vw - 32px), (max-width: 1320px) 58vw, 765px"
            />
          </div>
          <div className={styles.heroContent}>
            {hero.kicker && <p className={styles.kicker}><span aria-hidden="true" /> {hero.kicker}</p>}
            <h1 id="hero-title">{hero.title}{hero.emphasis && <><br /><em>{hero.emphasis}</em></>}</h1>
            {hero.description && <p className={styles.heroDescription}>{hero.description}</p>}
            <Link className={styles.primary} href={catalogHref()}>{hero.button}</Link>
          </div>
        </section>

        <section id="kategoriler" className={styles.categorySection} aria-labelledby="category-title">
          <div className={styles.collectionInner}>
            <h2 id="category-title">Kategorileri keşfet</h2>
            <div className={styles.categoryTiles}>
              {featuredCategories.map(({ name, product }) => (
                <Link href={catalogHref(name)} prefetch={false} className={styles.categoryTile} key={name}>
                  <span className={styles.categoryImage}>{product && <ProductImage {...product} decorative tile />}</span>
                  <span>{name}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {favorites.length > 0 && (
          <section id="cok-satanlar" className={styles.bestSellers} aria-labelledby="best-sellers-title">
            <div className={styles.collectionInner}>
              <div className={styles.collectionTop}>
                <div><h2 id="best-sellers-title">{bestSellers.title}</h2>{bestSellers.note && <p>{bestSellers.note}</p>}</div>
              </div>
              <BestSellersRail label={bestSellers.title}>
                <ProductCards products={favorites} whatsapp={settings.whatsapp} website={settings.website} />
              </BestSellersRail>
            </div>
          </section>
        )}

        <Catalog products={products} categories={categories} whatsapp={settings.whatsapp} website={settings.website} updatedAt={quote?.observedAt} {...filter} />

        <section id="iletisim" className={styles.contact} aria-labelledby="contact-title">
          <div className={styles.contactCopy}>
            <h2 id="contact-title">Bize ulaşın</h2>
            {(settings.whatsapp || settings.phone) && <p>Ürünlerin güncel fiyatı ve mağazadaki durumu hakkında bilgi alın.</p>}
            {settings.address && <address className={styles.address}>{settings.address}</address>}
            {!settings.address && !settings.whatsapp && !settings.phone && <p>Mağaza iletişim bilgileri henüz eklenmedi.</p>}
          </div>
          {(settings.whatsapp || settings.phone) && (
            <div className={styles.contactActions}>
              {settings.whatsapp && <a className={styles.primary} href={`https://wa.me/${settings.whatsapp}`}>WhatsApp’tan yaz</a>}
              {settings.phone && (
                <a className={styles.primary} data-secondary={Boolean(settings.whatsapp) || undefined} href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>
                  Telefonla ara
                </a>
              )}
            </div>
          )}
          <p className={styles.contactLegal}><Link href="/kvkk">KVKK aydınlatma metni</Link></p>
        </section>
      </main>
    </StorefrontFrame>
  );
}
