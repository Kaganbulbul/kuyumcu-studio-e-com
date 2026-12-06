import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { StorefrontFrame } from "@/components/storefront-frame";
import styles from "@/components/storefront.module.css";
import { getCatalogProduct, getShopSettings } from "@/lib/catalog-store";
import { formatPrice } from "@/lib/format-price";
import { ikasConnection, syncIkasForVisitor } from "@/lib/ikas-sync";
import { withdrawalExemptNote } from "@/lib/legal";
import { purchaseState } from "@/lib/purchase";
import { keepPricesFresh } from "@/lib/quote-refresh";
import { productWhatsApp } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Satın al", robots: { index: false, follow: false } };

// The step between the storefront and ikas checkout: the price is checked against the live
// quote and against what ikas holds, and only an exact match is sent on to ikas.
export default async function BuyPage({ params }: PageProps<"/satin-al/[id]">) {
  const { id } = await params;
  await connection();
  await keepPricesFresh();
  let product = await getCatalogProduct(id);
  if (!product) notFound();
  if (purchaseState(product) === "waiting") {
    await syncIkasForVisitor("Satın alma öncesi");
    product = await getCatalogProduct(id);
    if (!product) notFound();
  }
  const state = purchaseState(product);
  if (state === "off" || state === "sold-out") redirect(`/urun/${product.id}`);

  const mode = ikasConnection().mode;
  if (state === "ready" && mode === "live" && product.ikasUrl?.startsWith("https://")) redirect(product.ikasUrl);

  const settings = await getShopSettings();
  const contact = productWhatsApp(settings.whatsapp, settings.website, product.id, product.name);
  const price = product.priceKurus === null ? "" : formatPrice(product.priceKurus);

  return (
    <StorefrontFrame settings={settings} productId={product.id}>
      <main id="icerik" className={styles.checkout}>
        <nav className={styles.breadcrumb} aria-label="Bulunduğun yer">
          <Link href={`/urun/${product.id}`}>{product.name}</Link>
          <span aria-hidden="true">/</span>
          <span>Satın al</span>
        </nav>
        {state === "waiting" ? (
          <>
            <h1>Fiyat güncelleniyor</h1>
            <p className={styles.checkoutNotice} role="status">
              Altın kuru değiştiği için ödeme sayfasındaki fiyat yenileniyor. Birkaç dakika içinde tekrar deneyebilirsin.
            </p>
            <div className={styles.buyActions}>
              <Link className={styles.primary} href={`/satin-al/${product.id}`} prefetch={false}>Tekrar dene</Link>
              <Link className={styles.outline} href={`/urun/${product.id}`}>Ürüne dön</Link>
            </div>
          </>
        ) : (
          <>
            <h1>{product.name}</h1>
            <dl>
              <div><dt>Fiyat</dt><dd>{price}</dd></div>
              <div><dt>Ödeme sayfasındaki fiyat</dt><dd>{product.ikasPriceKurus === null ? "" : formatPrice(product.ikasPriceKurus)}</dd></div>
            </dl>
            {Boolean(product.withdrawalExempt) && <p className={styles.exemptNote} role="note">{withdrawalExemptNote}</p>}
            {mode === "test" ? (
              <p className={styles.checkoutNotice} role="status">
                <strong>Deneme modu.</strong> Çevrimiçi ödeme henüz açık değil, bu sayfadan ödeme alınmaz.
                Bağlantı kurulduğunda bu adım seni ikas’ın güvenli ödeme sayfasına götürecek.
              </p>
            ) : (
              <p className={styles.checkoutNotice} role="status">Ödeme sayfası şu an açılamadı. Biraz sonra tekrar dene.</p>
            )}
            <div className={styles.buyActions}>
              {contact ? <a className={styles.primary} href={contact}>WhatsApp’tan sipariş ver</a>
                : <Link className={styles.primary} href="/#iletisim">Mağaza iletişimi</Link>}
              <Link className={styles.outline} href={`/urun/${product.id}`}>Ürüne dön</Link>
            </div>
            <p className={styles.detailLegal}>
              Satın almadan önce <Link href="/mesafeli-satis">Mesafeli satış ve ön bilgilendirme</Link> ile{" "}
              <Link href="/iade-ve-teslimat">İade ve teslimat</Link> sayfalarını okuyabilirsin.
            </p>
          </>
        )}
      </main>
    </StorefrontFrame>
  );
}
