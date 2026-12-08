import Image from "next/image";
import Link from "next/link";
import { shopNotice } from "@/lib/chat-engine";
import { isNoticeConfigured } from "@/lib/whatsapp-notify";
import { categoryNameLimit, listCategoryCounts, listPriceChanges, listRequests, type AdminProduct, type ShopSettings } from "@/lib/catalog-store";
import { formatPrice } from "@/lib/format-price";
import { isLowStock, lowStockLimit, purchaseState } from "@/lib/purchase";
import { customMarginCategories, evaluatePrice, toleranceMillesimal } from "@/lib/pricing";
import {
  assistantReplyLimit, campaignIcons, campaignMessageLimit, campaignTargets, isCampaignLive,
  type AssistantContent, type BestSellerContent, type Campaign, type HeroContent, type SiteContent,
} from "@/lib/site-content";
import {
  createCategory, removeCategory, saveAssistant, saveBestSellers, saveCampaign, removeRequest, saveHero, saveMargin, saveSettings, sendTestNotice, updateBestSeller,
} from "./actions";
import { photoByteLimit } from "@/lib/photo-upload";
import { CampaignPreview, ImagePicker, SubmitButton } from "./panel-controls";
import { Thumb } from "./panel-products";
import styles from "./panel.module.css";

export const istanbulTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul",
});

export function OverviewSection({ products, settings, content }: { products: AdminProduct[]; settings: ShopSettings; content: SiteContent }) {
  const published = products.filter((product) => product.published);
  const todo = [
    !settings.whatsapp && { text: "WhatsApp numarası ekle", href: "/panel?bolum=magaza" },
    !settings.address && { text: "Mağaza adresini ekle", href: "/panel?bolum=magaza" },
    !settings.phone && { text: "Telefon numarası ekle", href: "/panel?bolum=magaza" },
    !settings.legalName && { text: "KVKK için ticari unvanı ekle", href: "/panel?bolum=magaza" },
    !settings.instagram && { text: "Instagram hesabını ekle", href: "/panel?bolum=magaza" },
    !products.some((product) => product.bestSellerRank !== null) && { text: "Çok satanları seç", href: "/panel?bolum=cok-satanlar" },
    published.some((product) => !product.hasPhoto) && { text: "Fotoğrafı olmayan ürünleri tamamla", href: "/panel?bolum=urunler&durum=fotografsiz" },
    published.some((product) => product.priceKurus === null) && { text: "Fiyatı olmayan ürünleri tamamla", href: "/panel?bolum=urunler&durum=fiyatsiz" },
  ].filter((item) => item !== false);

  const selling = products.filter((product) => product.onlineSale);
  const soldOut = selling.filter((product) => purchaseState(product) === "sold-out");
  const low = selling.filter(isLowStock).sort((a, b) => a.stock - b.stock);
  const waiting = selling.filter((product) => purchaseState(product) === "waiting");
  const sellableStock = selling.filter((product) => product.priceKurus !== null);
  const stockValue = sellableStock.reduce((sum, product) => sum + (product.priceKurus ?? 0) * product.stock, 0);
  const alerts = [...soldOut, ...low];

  return (
    <>
      <section className={styles.card} aria-labelledby="overview-title">
        <h2 id="overview-title">Özet</h2>
        <dl className={styles.facts}>
          <div><dt>Yayındaki ürün</dt><dd>{published.length}</dd></div>
          <div><dt>Taslak</dt><dd>{products.length - published.length}</dd></div>
          <div><dt>Çok satan</dt><dd>{products.filter((product) => product.bestSellerRank !== null).length}</dd></div>
          <div><dt>Kampanya</dt><dd>{isCampaignLive(content.campaign) ? "Yayında" : "Kapalı"}</dd></div>
        </dl>
      </section>
      <section className={styles.card} aria-labelledby="stock-title">
        <div className={styles.cardTop}>
          <h2 id="stock-title">Çevrimiçi satış ve stok</h2>
          <Link className={styles.secondary} href="/panel?bolum=urunler&durum=satista&sirala=stok-az">Stoğu yönet</Link>
        </div>
        <dl className={styles.facts}>
          <div><dt>Çevrimiçi satışta</dt><dd>{selling.length}</dd></div>
          <div><dt>Satışa hazır</dt><dd>{selling.filter((product) => purchaseState(product) === "ready").length}</dd></div>
          <div><dt>Toplam stok</dt><dd>{sellableStock.reduce((sum, product) => sum + product.stock, 0).toLocaleString("tr-TR")} adet</dd></div>
          <div data-tone={low.length ? "warn" : undefined}><dt>Az kalan (≤{lowStockLimit})</dt><dd>{low.length}</dd></div>
          <div data-tone={soldOut.length ? "bad" : undefined}><dt>Tükenen</dt><dd>{soldOut.length}</dd></div>
          <div data-tone={waiting.length ? "warn" : undefined}><dt>ikas’a gönderilecek</dt><dd>{waiting.length}</dd></div>
        </dl>
        <p className={styles.hint}>Stok değeri, güncel vitrin fiyatıyla: <strong>{formatPrice(stockValue)}</strong>. Kur değiştikçe bu tutar da değişir.</p>
        {alerts.length > 0 ? (
          <>
            <h3 className={styles.subTitle}>Stok uyarıları</h3>
            <ul className={styles.list}>
              {alerts.slice(0, 8).map((product) => (
                <li key={product.id} data-alert={purchaseState(product) === "sold-out" ? "bad" : "warn"}>
                  <Thumb product={product} />
                  <div className={styles.listText}>
                    <strong>{product.name}</strong>
                    <p>{purchaseState(product) === "sold-out" ? "Tükendi, vitrinde “Stokta yok”" : `Son ${product.stock} parça`} · {product.category}</p>
                  </div>
                  <div className={styles.rowActions}>
                    <Link className={styles.secondary} href={`/panel?bolum=urunler&durum=${purchaseState(product) === "sold-out" ? "tukenen" : "az-kalan"}#stok-${product.id}`} aria-label={`${product.name} stoğunu güncelle`}>Stok ekle</Link>
                  </div>
                </li>
              ))}
            </ul>
            {alerts.length > 8 && <p className={styles.hint}><Link href="/panel?bolum=urunler&durum=az-kalan">Tüm uyarıları gör ({alerts.length})</Link></p>}
          </>
        ) : selling.length > 0 && <p className={styles.hint}>Stokta azalan ürün yok.</p>}
      </section>
      <section className={styles.card}>
        <h2>Sık kullanılanlar</h2>
        <div className={styles.quick}>
          <Link href="/panel?urun=yeni">Ürün ekle</Link>
          <Link href="/panel?bolum=urunler&sirala=stok-az">Stok güncelle</Link>
          <Link href="/panel?bolum=satis">ikas eşitleme</Link>
          <Link href="/panel?bolum=kampanya">Kampanya yaz</Link>
          <Link href="/panel?bolum=cok-satanlar">Çok satanları sırala</Link>
          <Link href="/panel?bolum=vitrin">Ana sayfa metni</Link>
          <Link href="/panel?bolum=whatsapp">Hazır yanıtlar</Link>
          <Link href="/kvkk">KVKK metnini gör</Link>
        </div>
      </section>
      {todo.length > 0 && (
        <section className={styles.card}>
          <h2>Eksikler</h2>
          <ul className={styles.links}>{todo.map((item) => <li key={item.text}><Link href={item.href}>{item.text}</Link></li>)}</ul>
        </section>
      )}
    </>
  );
}

export function BestSellersSection({ products, content }: { products: AdminProduct[]; content: BestSellerContent }) {
  const chosen = products.filter((product) => product.bestSellerRank !== null)
    .sort((a, b) => Number(a.bestSellerRank) - Number(b.bestSellerRank));
  const others = products.filter((product) => product.bestSellerRank === null);
  const change = (product: AdminProduct, value: string, text: string, disabled = false) => (
    <form action={updateBestSeller}>
      <input type="hidden" name="id" value={product.id} /><input type="hidden" name="change" value={value} />
      {!disabled && <SubmitButton className={styles.secondary} label={`${product.name}: ${text}`}>{text}</SubmitButton>}
    </form>
  );
  return (
    <>
      <section className={styles.card}>
        <h2>Çok satanlar</h2>
        <form action={saveBestSellers} className={styles.form}>
          <label className={styles.check}><input name="active" type="checkbox" defaultChecked={content.active} />Ana sayfada göster</label>
          <label>Bölüm başlığı<input name="title" defaultValue={content.title} required maxLength={60} /></label>
          <label>Çok satanlar metni<input name="note" defaultValue={content.note} maxLength={160} /></label>
          <SubmitButton>Bölümü kaydet</SubmitButton>
        </form>
      </section>
      <section className={styles.card}>
        <h2>Sıralama</h2>
        {chosen.length === 0 && <p className={styles.hint}>Henüz ürün seçilmedi. Seçilmediği sürece bölüm vitrinde görünmez.</p>}
        <ol className={styles.list}>
          {chosen.map((product, index) => (
            <li key={product.id}>
              <Thumb product={product} />
              <div className={styles.listText}><strong>{index + 1}. {product.name}</strong><p>{product.category}{!product.published && " · Taslak, vitrinde görünmez"}</p></div>
              <div className={styles.rowActions}>
                {change(product, "up", "Yukarı", index === 0)}
                {change(product, "down", "Aşağı", index === chosen.length - 1)}
                {change(product, "remove", "Çıkar")}
              </div>
            </li>
          ))}
        </ol>
      </section>
      {others.length > 0 && (
        <section className={styles.card}>
          <h2>Ürün ekle</h2>
          <form action={updateBestSeller} className={styles.form}>
            <input type="hidden" name="change" value="add" />
            <label>Ürün<select name="id" required defaultValue="">
              <option value="" disabled>Ürün seçin</option>
              {others.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.category}</option>)}
            </select></label>
            <SubmitButton>Çok satanlara ekle</SubmitButton>
          </form>
        </section>
      )}
    </>
  );
}

export function CampaignSection({ campaign, categories }: { campaign: Campaign; categories: string[] }) {
  const live = isCampaignLive(campaign);
  return (
    <section className={styles.card}>
      <div className={styles.cardTop}><h2>Kampanya şeridi</h2><p className={styles.badges}><span data-on={live ? "" : undefined}>{live ? "Şu an yayında" : "Şu an kapalı"}</span></p></div>
      <p className={styles.hint}>Her sayfanın en üstünde görünür. Birden çok duyuru sırayla döner. Yalnızca duyuru metnidir, ürün fiyatlarını değiştirmez.</p>
      <CampaignPreview initial={campaign}>
        <form action={saveCampaign} className={styles.form}>
          <label className={styles.check}><input name="active" type="checkbox" defaultChecked={campaign.active} />Kampanyayı yayımla</label>
          {Array.from({ length: campaignMessageLimit }, (_, index) => (
            <label key={index}>{index + 1}. duyuru<input name="message" defaultValue={campaign.messages[index] ?? ""} maxLength={120} /></label>
          ))}
          <div className={styles.columns}>
            <label>Şerit rengi<input name="color" type="color" defaultValue={campaign.color} /></label>
            <label>Simge<select name="icon" defaultValue={campaign.icon}>
              <option value="">Simge yok</option>
              {Object.entries(campaignIcons).map(([value, icon]) => <option key={value} value={value}>{icon.label}</option>)}
            </select></label>
          </div>
          <label>Tıklanınca açılacak yer<select name="target" defaultValue={campaign.target}>
            {campaignTargets(categories).map((target) => <option key={target.value} value={target.value}>{target.label}</option>)}
          </select></label>
          <div className={styles.columns}>
            <label>Başlangıç<input name="startsOn" type="date" defaultValue={campaign.startsOn} /></label>
            <label>Son gün<input name="endsOn" type="date" defaultValue={campaign.endsOn} /></label>
          </div>
          <p className={styles.hint}>Tarih boşsa kampanya sen kapatana kadar kalır. Son gün dahildir.</p>
          <SubmitButton>Kampanyayı kaydet</SubmitButton>
        </form>
      </CampaignPreview>
    </section>
  );
}

export function HeroSection({ hero }: { hero: HeroContent }) {
  return (
    <section className={styles.card}>
      <h2>Ana sayfa girişi</h2>
      <form action={saveHero} className={styles.form}>
        <label>Üst yazı<input name="kicker" defaultValue={hero.kicker} maxLength={60} /></label>
        <div className={styles.columns}>
          <label>Başlık<input name="title" defaultValue={hero.title} required maxLength={60} /></label>
          <label>Vurgulu satır<input name="emphasis" defaultValue={hero.emphasis} maxLength={60} /></label>
        </div>
        <label>Açıklama<textarea name="description" defaultValue={hero.description} rows={3} maxLength={300} /></label>
        <label>Düğme yazısı<input name="button" defaultValue={hero.button} required maxLength={40} /></label>
        <fieldset>
          <legend>Büyük fotoğraf</legend>
          <Image unoptimized className={styles.heroImage} src={hero.imageId === null ? "/tasarim/antrasit.webp" : `/vitrin-gorseli/${hero.imageId}`} alt="Ana sayfadaki büyük fotoğraf" width={300} height={200} />
          <ImagePicker byteLimit={photoByteLimit} />
          <p className={styles.hint}>Yatay fotoğraf seçin. En fazla 8 MB.</p>
          <label>Fotoğraf açıklaması<input name="imageAlt" defaultValue={hero.imageAlt} maxLength={120} placeholder="Örneğin: Vitrinde altın bilezikler" aria-describedby="hero-alt-help" /></label>
          <p id="hero-alt-help" className={styles.hint}>Görme engelli ziyaretçilere ve Google’a fotoğrafta ne olduğunu anlatır.</p>
          {hero.imageId !== null && <label className={styles.check}><input name="removeImage" type="checkbox" />İlk fotoğrafa dön</label>}
        </fieldset>
        <SubmitButton>Ana sayfayı kaydet</SubmitButton>
      </form>
    </section>
  );
}

export function AssistantSection({ assistant, whatsapp }: { assistant: AssistantContent; whatsapp: string }) {
  return (
    <section className={styles.card}>
      <h2>WhatsApp düğmesi ve hazır yanıtlar</h2>
      <p className={styles.hint}>Sağ alttaki düğme her vitrin sayfasında durur. Aşağıdaki yanıtlar sitede anında verilir. Ürün adı yazan ziyaretçiye katalogdan fiyat gösterilir. Numara: {whatsapp ? `+${whatsapp}` : "henüz eklenmedi"}. <Link href="/panel?bolum=magaza">Numarayı düzenle</Link></p>
      <form action={saveAssistant} className={styles.form}>
        <label className={styles.check}><input name="active" type="checkbox" defaultChecked={assistant.active} />Düğmeyi göster</label>
        <label>Karşılama<textarea name="greeting" defaultValue={assistant.greeting} rows={2} required maxLength={300} /></label>
        {Array.from({ length: assistantReplyLimit }, (_, index) => {
          const reply = assistant.replies[index];
          return (
            <fieldset key={index}>
              <legend>{index + 1}. hazır yanıt</legend>
              <div className={styles.columns}>
                <label>Soru<input name="question" defaultValue={reply?.question} maxLength={80} /></label>
                <label>Anahtar kelimeler<input name="keywords" defaultValue={reply?.keywords} maxLength={200} placeholder="stok, var mı" /></label>
              </div>
              <label>Yanıt<textarea name="answer" defaultValue={reply?.answer} rows={2} maxLength={500} /></label>
            </fieldset>
          );
        })}
        <p className={styles.hint}>Yanıta {"{adres}"} veya {"{telefon}"} yazarsan mağaza bilgisi otomatik gelir. Boş bırakılan soru gösterilmez.</p>
        <label>Yanıt bulunamazsa<textarea name="fallback" defaultValue={assistant.fallback} rows={2} required maxLength={300} /></label>
        <SubmitButton>Yanıtları kaydet</SubmitButton>
      </form>
    </section>
  );
}

export function ShopSection({ settings }: { settings: ShopSettings }) {
  return (
    <section className={styles.card} id="magaza">
      <h2>Mağaza bilgileri</h2>
      <form action={saveSettings} className={styles.form}>
        <div className={styles.columns}>
          <label>WhatsApp numarası<input name="whatsapp" type="tel" defaultValue={settings.whatsapp} placeholder="+90 5…" maxLength={25} /></label>
          <label>Telefon<input name="phone" type="tel" defaultValue={settings.phone} maxLength={20} /></label>
          <label>E-posta<input name="email" type="email" defaultValue={settings.email} maxLength={120} /></label>
        </div>
        <label>Ticari unvan<input name="legalName" defaultValue={settings.legalName} maxLength={200} aria-describedby="legal-name-help" /></label>
        <p id="legal-name-help" className={styles.hint}>KVKK aydınlatma metninde veri sorumlusu olarak görünür.</p>
        <label>Mağaza adresi<textarea name="address" defaultValue={settings.address} rows={2} maxLength={300} /></label>
        <label>Instagram kullanıcı adı<input name="instagram" defaultValue={settings.instagram} placeholder="altinyuvakuyumculuk" maxLength={80} autoCapitalize="none" spellCheck={false} aria-describedby="instagram-help" /></label>
        <p id="instagram-help" className={styles.hint}>Menüde “Bizi takip edin” başlığı altında görünür. @ işareti veya profil bağlantısı da yazılabilir.</p>
        <label>Web sitesi adresi<input name="website" type="url" defaultValue={settings.website} placeholder="https://…" aria-describedby="site-address-help" /></label>
        <p id="site-address-help" className={styles.hint}>Site adresi girildiğinde WhatsApp mesajına ürün bağlantısı eklenir.</p>
        <SubmitButton>Bilgileri kaydet</SubmitButton>
      </form>
    </section>
  );
}

export async function CategoriesSection() {
  const categories = await listCategoryCounts();
  return (
    <>
      <section className={styles.card}>
        <h2>Kategoriler</h2>
        <p className={styles.hint}>Vitrindeki ürün grupları bu sırayla görünür. “Tümü” her zaman ilk sıradadır. Yeni kategori listenin sonuna eklenir.</p>
        <ul className={styles.list}>
          {categories.map((category) => (
            <li key={category.name} className={styles.plainRow}>
              <div className={styles.listText}>
                <strong>{category.name}</strong>
                <p>{category.products ? `${category.products} ürün` : "Ürün yok"}</p>
              </div>
              <div className={styles.rowActions}>
                {category.products === 0 ? (
                  <form action={removeCategory}>
                    <input type="hidden" name="name" value={category.name} />
                    <SubmitButton className={styles.secondary} label={`${category.name} kategorisini sil`} confirm={`${category.name} kategorisi silinsin mi?`}>Sil</SubmitButton>
                  </form>
                ) : <Link className={styles.secondary} href={`/panel?bolum=urunler&kategori=${encodeURIComponent(category.name)}`} aria-label={`${category.name} ürünlerini gör`}>Ürünleri gör</Link>}
              </div>
            </li>
          ))}
        </ul>
        <p className={styles.hint}>İçinde ürün olan kategori silinemez. Önce ürünleri başka kategoriye taşıyın veya silin.</p>
      </section>
      <section className={styles.card}>
        <h2>Yeni kategori</h2>
        <form action={createCategory} className={styles.form}>
          <label>Kategori adı<input name="name" required maxLength={categoryNameLimit} placeholder="Örneğin Halhal" /></label>
          <SubmitButton>Kategori ekle</SubmitButton>
        </form>
      </section>
    </>
  );
}

const noticeLabels: Record<string, string> = {
  sent: "WhatsApp bildirimi iletildi", failed: "Bildirim gönderilemedi", off: "Bildirim kurulmadı", pending: "Bildirim bekliyor",
};

export async function RequestsSection({ whatsapp }: { whatsapp: string }) {
  const requests = await listRequests();
  const ready = isNoticeConfigured() && Boolean(whatsapp);
  return (
    <>
      <section className={styles.card}>
        <div className={styles.cardTop}><h2>Talepler</h2><p className={styles.badges}><span data-on={ready ? "" : undefined}>{ready ? "WhatsApp bildirimi açık" : "WhatsApp bildirimi kapalı"}</span></p></div>
        <p className={styles.hint}>Sohbette “WhatsApp’ta gönder” düğmesine basan ziyaretçiler. Ziyaretçi WhatsApp’ta gönderimi tamamlamamış olabilir. Kayıtlar 30 gün sonra silinir.</p>
        {requests.length === 0 && <p className={styles.hint}>Henüz talep yok.</p>}
        <ul className={styles.list}>
          {requests.map((request) => (
            <li key={request.id} className={styles.plainRow}>
              <div className={styles.listText}>
                <strong>{shopNotice(request.name, request.productName)}</strong>
                <p>{istanbulTime.format(new Date(request.createdAt))} · {noticeLabels[request.notice] ?? request.notice}</p>
              </div>
              <div className={styles.rowActions}>
                <form action={removeRequest}><input type="hidden" name="id" value={request.id} /><SubmitButton className={styles.secondary} label={`${request.name} talebini sil`}>Sil</SubmitButton></form>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.card}>
        <h2>WhatsApp bildirimi</h2>
        <p className={styles.hint}>{ready ? `Her talepte +${whatsapp} numarasına bildirim gider.` : "Bildirim için WhatsApp Business Platform hesabı, gönderen olarak ayrı bir numara ve onaylı bir şablon gerekir. Kurulum adımları README dosyasındadır."}</p>
        <form action={sendTestNotice} className={styles.form}><SubmitButton className={styles.secondary}>Deneme bildirimi gönder</SubmitButton></form>
      </section>
    </>
  );
}

const reasons: Record<string, string> = {
  initialize: "İlk fiyat", refresh: "10 dakikalık yenileme", increase: "Kur yükseldi", decrease: "Kur düştü", panel: "Panelden",
  margin: "Kâr payı değişti",
};

const percent = (basisPoints: number) => `%${(basisPoints / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}`;

export async function PriceSection({ margin, rateKurus }: { margin: number; rateKurus: number | null }) {
  const changes = await listPriceChanges(40);
  const example = rateKurus === null ? null : evaluatePrice({
    weightMilligrams: 1000, purityMillesimal: 995, additionalMillesimal: 0, quoteKurusPerGram: rateKurus, marginBasisPoints: margin,
  }).priceKurus;
  return (
    <>
    <section className={styles.card}>
      <div className={styles.cardTop}><h2>Yüzde kâr payı</h2><p className={styles.badges}><span>{`Şu an ${percent(margin)}`}</span></p></div>
      <p className={styles.hint}>
        Ürün formunda kâr türü “Yüzde” seçili ve kendi yüzdesi mağaza oranında bırakılmış ürünlerin fiyatı, has altın kuruyla hesaplanan baz fiyatın üzerine bu oran eklenerek bulunur. Kendi yüzdesi girilmiş ürünler bu orandan etkilenmez.
        Yeni kurulumda {customMarginCategories.join(" ve ")} grupları yüzdeyle başlar. “Ek milyem” seçili ürünlere yüzde eklenmez: fiyatları gram × (ayar + ek milyem) × has altın kurudur.
      </p>
      <form action={saveMargin} className={styles.form}>
        <label>Kâr payı (%)
          <input name="margin" inputMode="decimal" defaultValue={(margin / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}
            required maxLength={6} pattern="\s*%?\s*\d{1,2}([.,]\d{1,2})?\s*" aria-describedby="margin-help" />
        </label>
        <p id="margin-help" className={styles.hint}>
          0 ile 20 arasında yazın, örneğin 3 veya 2,5. Kaydettiğinizde yüzdeli ürünlerin fiyatları güncel kurla hemen yeniden hesaplanır.
          Kur her ziyarette okunur. Fiyat hedeften {toleranceMillesimal} milyemden fazla saparsa hemen, değilse 10 dakikalık yenilemede güncellenir.
          {example !== null && <> Şu anki oranla 1 gram 24 ayar (995) altın: {formatPrice(example)}.</>}
        </p>
        <SubmitButton>Kâr payını kaydet</SubmitButton>
      </form>
    </section>
    <section className={styles.card}>
      <h2>Son fiyat değişiklikleri</h2>
      {changes.length === 0 ? <p className={styles.hint}>Henüz fiyat değişikliği yok.</p> : (
        <div className={styles.tableWrap} tabIndex={0} role="group" aria-label="Fiyat değişiklikleri tablosu">
          <table>
            <thead><tr><th>Ürün</th><th>Önceki</th><th>Yeni</th><th>Neden</th><th>Zaman</th></tr></thead>
            <tbody>
              {changes.map((change) => (
                <tr key={change.id}>
                  <td>{change.name}</td>
                  <td>{change.previousKurus === null ? "Yok" : formatPrice(change.previousKurus)}</td>
                  <td>{formatPrice(change.priceKurus)}</td>
                  <td>{reasons[change.reason] ?? change.reason}</td>
                  <td>{istanbulTime.format(new Date(change.observedAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
    </>
  );
}
