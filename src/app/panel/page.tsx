import { keepPricesFresh } from "@/lib/quote-refresh";
import type { Metadata } from "next";
import Link from "next/link";
import { store } from "@/lib/catalog";
import { getAdminProduct, getCustomMargin, getQuoteStatus, getShopSettings, getSiteContent, listAdminProducts, listCategories, listIkasLinks, listIkasRuns } from "@/lib/catalog-store";
import { ikasConnection, ikasKeysPresent } from "@/lib/ikas-sync";
import { formatPrice } from "@/lib/format-price";
import { isPanelConfigured, isPanelSignedIn } from "@/lib/panel-auth";
import { login, logout } from "./actions";
import { NoticeCleaner, SubmitButton } from "./panel-controls";
import { ProductForm, ProductList } from "./panel-products";
import { OnlineSaleSection } from "./panel-sale";
import {
  AssistantSection, BestSellersSection, CampaignSection, CategoriesSection, HeroSection, OverviewSection, PriceSection, RequestsSection, ShopSection,
  istanbulTime,
} from "./panel-sections";
import styles from "./panel.module.css";

export const metadata: Metadata = { title: `Mağaza paneli · ${store.fullName}` };

const notices: Record<string, string> = {
  "features-invalid": "Ürün özellikleri en fazla 20 satır olabilir, her satır en fazla 160 karakter.",
  login: "Parola geçersiz.",
  "login-locked": "Çok fazla hatalı deneme yapıldı. 15 dakika sonra tekrar deneyin.",
  invalid: "Ürün adını, kategoriyi ve metin alanlarını kontrol edin.",
  pricing: "Fiyat için gram, ayar milyemi ve ek milyemin üçünü de doldurun.",
  photo: "Fotoğraf kaydedilemedi. JPEG, PNG veya WebP seçin. Bir fotoğraf 8 MB’yi, bir üründeki fotoğraflar 6 adedi geçmemeli.",
  conflict: "Ürün başka bir oturumda değişti. Güncel bilgileri kontrol edip tekrar kaydedin.",
  saved: "Ürün kaydedildi.",
  published: "Yayın durumu değişti.",
  deleted: "Ürün silindi.",
  "content-saved": "Değişiklik kaydedildi ve vitrine yansıdı.",
  "content-invalid": "Zorunlu alanları ve metin uzunluklarını kontrol edin.",
  "campaign-invalid": "Yayındaki kampanya için en az bir duyuru yazın. Bitiş tarihi başlangıçtan önce olamaz.",
  "assistant-invalid": "Karşılama ve yönlendirme metinlerini, her soru için de yanıtı doldurun.",
  "settings-invalid": "WhatsApp numarasını ülke koduyla, site adresini https:// ile girin. Telefon, e-posta ve metin alanlarını kontrol edin.",
  "request-deleted": "Talep silindi.",
  "notice-sent": "Deneme bildirimi WhatsApp’a iletildi.",
  "notice-failed": "Deneme bildirimi gönderilemedi. Erişim anahtarını, gönderen numarayı ve şablonu kontrol edin.",
  "notice-off": "Bildirim henüz kurulmadı. WhatsApp numarasını ve Business Platform bilgilerini girin.",
  "settings-saved": "Mağaza bilgileri kaydedildi.",
  "category-saved": "Kategori eklendi ve vitrine yansıdı.",
  "category-deleted": "Kategori silindi.",
  "category-invalid": "Kategori adını en fazla 40 karakterle yazın.",
  "category-exists": "Bu adla bir kategori zaten var.",
  "category-in-use": "Bu kategoride ürün var. Önce ürünleri başka kategoriye taşıyın veya silin.",
  "margin-saved": "Kâr payı kaydedildi. Gram altın ve sarrafiye fiyatları güncel kurla yeniden hesaplandı.",
  "margin-invalid": "Kâr payını 0 ile 20 arasında, en fazla iki ondalıkla yazın. Örneğin 3 veya 2,5.",
  "sale-invalid": "Stok adedini 0 ile 999 arasında yazın. Çevrimiçi satış için fiyat alanlarının üçü de dolu olmalı.",
  "delete-listed": "Bu ürün çevrimiçi satışta. Önce “ikas üzerinden çevrimiçi sat” kutusunu kaldırıp kaydedin, sonra silin.",
  "stock-saved": "Stok güncellendi ve vitrine yansıdı.",
  "stock-invalid": "Stok adedini 0 ile 999 arasında tam sayı olarak yazın.",
  synced: "Ürünler ikas ile eşitlendi.",
  "sync-partial": "Bazı ürünler gönderilemedi. Hata ayrıntısı ürünün yanında yazıyor.",
  "sync-failed": "Eşitleme yapılamadı. Biraz sonra tekrar deneyin.",
};
const successes = new Set(["stock-saved", "synced", "saved", "published", "deleted", "content-saved", "settings-saved", "request-deleted", "notice-sent", "category-saved", "category-deleted", "margin-saved"]);

const sections = [
  { id: "ozet", label: "Özet" },
  { id: "urunler", label: "Ürünler ve stok" },
  { id: "kategoriler", label: "Kategoriler" },
  { id: "cok-satanlar", label: "Çok satanlar" },
  { id: "satis", label: "Çevrimiçi satış" },
  { id: "talepler", label: "Talepler" },
  { id: "kampanya", label: "Kampanya" },
  { id: "vitrin", label: "Ana sayfa" },
  { id: "whatsapp", label: "WhatsApp yanıtları" },
  { id: "magaza", label: "Mağaza bilgileri" },
  { id: "fiyat", label: "Kur ve fiyat" },
];

export default async function Panel({ searchParams }: PageProps<"/panel">) {
  const params = await searchParams;
  const read = (name: string) => typeof params[name] === "string" ? params[name] : "";
  const notice = read("notice");
  const message = Object.hasOwn(notices, notice) ? notices[notice] : undefined;

  if (!(await isPanelSignedIn())) {
    return (
      <main className={`${styles.panel} ${styles.login}`}>
        <Link className={styles.back} href="/">Vitrine dön</Link>
        <h1>Kuyumcu girişi</h1>
        {message && <><NoticeCleaner /><p className={styles.notice} role="alert">{message}</p></>}
        {isPanelConfigured() ? (
          <form action={login} className={styles.form}>
            <label>Panel parolası<input type="password" name="password" autoComplete="current-password" required maxLength={256} /></label>
            <SubmitButton>Giriş yap</SubmitButton>
          </form>
        ) : <p>Panel parolası henüz kurulmadı.</p>}
      </main>
    );
  }

  const productId = read("urun");
  const requested = productId ? "urunler" : read("bolum");
  const current = sections.find((section) => section.id === requested) ?? sections[0];
  // The product list shows the live markup, so it reads the live quote first, like the storefront.
  if (current.id === "urunler" && !productId) await keepPricesFresh();
  const edited = productId && productId !== "yeni" ? await getAdminProduct(productId) : undefined;
  const products = await listAdminProducts();
  const categories = await listCategories();
  const settings = await getShopSettings();
  const content = await getSiteContent();
  const quote = await getQuoteStatus();

  return (
    <div className={styles.panel}>
      <header className={styles.top}>
        <div><p>Kuyumcu Studio · Demo</p><h1>Mağaza paneli</h1></div>
        <div className={styles.topActions}>
          <Link className={styles.secondary} href="/">Vitrini aç</Link>
          <form action={logout}><button className={styles.secondary}>Çıkış yap</button></form>
        </div>
      </header>
      <div className={styles.layout}>
        <nav className={styles.nav} aria-label="Panel bölümleri">
          {sections.map((section) => (
            <Link key={section.id} href={`/panel?bolum=${section.id}`} aria-current={section === current ? "page" : undefined}>{section.label}</Link>
          ))}
        </nav>
        <main className={styles.main}>
          {message && <><NoticeCleaner /><p className={styles.notice} data-ok={successes.has(notice) || undefined} role={successes.has(notice) ? "status" : "alert"}>{message}</p></>}
          {quote.lastCheck?.succeeded === 0 && <p className={styles.notice} role="status">Son kur okuması başarısız. Kayıtlı fiyatlar korunuyor.</p>}
          {productId ? <ProductForm key={edited?.id ?? "new"} product={edited} categories={categories} missing={productId !== "yeni" && !edited} margin={await getCustomMargin()} />
            : current.id === "urunler" ? <ProductList products={products} categories={categories} query={read("ara")} category={read("kategori")} state={read("durum")} order={read("sirala")} rateKurus={quote.quote?.rateKurus ?? null} margin={await getCustomMargin()} />
            : current.id === "kategoriler" ? <CategoriesSection />
            : current.id === "cok-satanlar" ? <BestSellersSection products={products} content={content.bestSellers} />
            : current.id === "satis" ? <OnlineSaleSection products={products} runs={await listIkasRuns(10)}
                syncedAt={new Map((await listIkasLinks()).map((link) => [link.productId, link.syncedAt]))}
                mode={ikasConnection().mode} keysPresent={ikasKeysPresent()} />
            : current.id === "talepler" ? <RequestsSection whatsapp={settings.whatsapp} />
            : current.id === "kampanya" ? <CampaignSection campaign={content.campaign} categories={categories} />
            : current.id === "vitrin" ? <HeroSection hero={content.hero} />
            : current.id === "whatsapp" ? <AssistantSection assistant={content.assistant} whatsapp={settings.whatsapp} />
            : current.id === "magaza" ? <ShopSection settings={settings} />
            : current.id === "fiyat" ? <PriceSection margin={await getCustomMargin()} rateKurus={quote.quote?.rateKurus ?? null} />
            : <OverviewSection products={products} settings={settings} content={content} />}
          <p className={styles.quoteLine}>
            {quote.quote ? <>Has altın satış: {formatPrice(quote.quote.rateKurus)} / gram · <time dateTime={quote.quote.observedAt}>{istanbulTime.format(new Date(quote.quote.observedAt))}</time></>
              : "Henüz geçerli bir kur okunmadı."}
          </p>
        </main>
      </div>
    </div>
  );
}
