import Image from "next/image";
import Link from "next/link";
import { matchesCatalogQuery } from "@/lib/catalog-filter";
import { categoryNameLimit, productPhotoLimit, type AdminProduct } from "@/lib/catalog-store";
import { formatPrice } from "@/lib/format-price";
import { formatSpecs } from "@/lib/format-specs";
import { SpecText } from "@/components/spec-text";
import { photoByteLimit } from "@/lib/photo-upload";
import { productPhotoUrl } from "@/lib/photo-url";
import { liveMarkupMillesimal, marginFor, targetMarkupMillesimal, toleranceMillesimal } from "@/lib/pricing";
import { PriceRefresher } from "@/components/price-refresher";
import { isLowStock, lowStockLimit, purchaseLabels, purchaseState, stockLimit } from "@/lib/purchase";
import { changeStock, deleteProduct, saveProduct, togglePublished } from "./actions";
import { CategoryPicker, PhotoPicker, ProfitPicker, PurityPicker, StockCountInput, StockInput, SubmitButton } from "./panel-controls";
import styles from "./panel.module.css";

const states: Record<string, (product: AdminProduct) => boolean> = {
  yayinda: (product) => Boolean(product.published),
  taslak: (product) => !product.published,
  fotografsiz: (product) => !product.hasPhoto,
  fiyatsiz: (product) => product.priceKurus === null,
  satista: (product) => Boolean(product.onlineSale),
  "az-kalan": (product) => isLowStock(product),
  tukenen: (product) => purchaseState(product) === "sold-out",
  bekleyen: (product) => purchaseState(product) === "waiting",
};

/** Counted chips above the list; each one is a filter link. */
const quickFilters: { state: string; label: string; warn?: boolean }[] = [
  { state: "", label: "Tümü" },
  { state: "yayinda", label: "Yayında" },
  { state: "taslak", label: "Taslak" },
  { state: "satista", label: "Çevrimiçi satışta" },
  { state: "az-kalan", label: `Az kalan (≤${lowStockLimit})`, warn: true },
  { state: "tukenen", label: "Tükenen", warn: true },
  { state: "bekleyen", label: "ikas’a gönderilecek", warn: true },
];

export function Thumb({ product }: { product: AdminProduct }) {
  return (
    <span className={styles.thumb}>
      {product.hasPhoto && <Image unoptimized src={productPhotoUrl(product.id, product.photoIds[0], true)} alt="" width={56} height={56} />}
    </span>
  );
}

// Products are numbered in the order they were added, so "newest" is the highest number.
const byPrice = (product: AdminProduct) => product.priceKurus ?? -1;
const orders: Record<string, (a: AdminProduct, b: AdminProduct) => number> = {
  yeni: (a, b) => b.addedOrder - a.addedOrder,
  eski: (a, b) => a.addedOrder - b.addedOrder,
  "stok-az": (a, b) => a.stock - b.stock || a.addedOrder - b.addedOrder,
  "stok-cok": (a, b) => b.stock - a.stock || a.addedOrder - b.addedOrder,
  "fiyat-artan": (a, b) => byPrice(a) - byPrice(b),
  "fiyat-azalan": (a, b) => byPrice(b) - byPrice(a),
};

/** What the stock means on the storefront, in words and as a tone for the badge. */
function stockStatus(product: AdminProduct): { text: string; tone?: "ok" | "warn" | "bad" } {
  if (!product.onlineSale) return { text: "Yalnızca mağazada / WhatsApp" };
  const state = purchaseState(product);
  if (state === "off") return { text: "Fiyat yok, satışa kapalı", tone: "bad" };
  if (state === "sold-out") return { text: "Tükendi, vitrinde “Stokta yok”", tone: "bad" };
  if (isLowStock(product)) return { text: `Son ${product.stock} parça`, tone: "warn" };
  return { text: "Stokta", tone: "ok" };
}

/** Inline stock control: −, the count with its own save, +. Three forms so Enter always saves the typed count. */
function StockControl({ product, back }: { product: AdminProduct; back: string }) {
  const hidden = <><input type="hidden" name="id" value={product.id} /><input type="hidden" name="back" value={back} /></>;
  const status = stockStatus(product);
  return (
    <div className={styles.stockCell} id={`stok-${product.id}`}>
      <span className={styles.cellLabel}>Stok</span>
      <div className={styles.stepper}>
        <form action={changeStock}>
          {hidden}<input type="hidden" name="change" value="-1" />
          {product.stock > 0
            ? <SubmitButton className={styles.stepButton} label={`${product.name}: stoğu bir azalt`} pendingText="…">−</SubmitButton>
            : <button type="button" className={styles.stepButton} disabled aria-label={`${product.name}: stok zaten 0`}>−</button>}
        </form>
        <form action={changeStock} className={styles.stockSet}>
          {hidden}
          <StockCountInput value={product.stock} key={product.stock} limit={stockLimit} label={`${product.name} stok adedi`} />
          <SubmitButton className={styles.stepSave} label={`${product.name}: stok adedini kaydet`} pendingText="…">Kaydet</SubmitButton>
        </form>
        <form action={changeStock}>
          {hidden}<input type="hidden" name="change" value="+1" />
          {product.stock < stockLimit
            ? <SubmitButton className={styles.stepButton} label={`${product.name}: stoğu bir artır`} pendingText="…">+</SubmitButton>
            : <button type="button" className={styles.stepButton} disabled aria-label={`${product.name}: stok en fazla ${stockLimit}`}>+</button>}
        </form>
      </div>
      <span className={styles.stockStatus} data-tone={status.tone}>{status.text}</span>
    </div>
  );
}

// Two decimals: 995 × %3 is 29,85, and one decimal would split identical prices into 29,8 and 29,9 by kuruş rounding.
const millesimal = (value: number) => value.toLocaleString("tr-TR", { maximumFractionDigits: 2 });

/** Live check of the markup: what the published price carries at the current quote, next to the target. */
function MarkupCheck({ product, rateKurus, margin }: { product: AdminProduct; rateKurus: number | null; margin: number }) {
  const { priceKurus, weightMilligrams, purityMillesimal, additionalMillesimal } = product;
  if (priceKurus === null || rateKurus === null || !weightMilligrams || !purityMillesimal || additionalMillesimal === null) {
    return <span className={styles.markup}>Kâr: hesaplanamıyor</span>;
  }
  const live = liveMarkupMillesimal(priceKurus, weightMilligrams, purityMillesimal, rateKurus);
  const groupMargin = marginFor(product.profitMode, margin, product.marginBp);
  const target = targetMarkupMillesimal(purityMillesimal, additionalMillesimal, groupMargin);
  const off = Math.abs(live - target) > toleranceMillesimal + 0.05;
  return (
    <span className={styles.markup} data-off={off || undefined}>
      Kâr: <strong>{live >= 0 ? "+" : ""}{millesimal(live)} milyem</strong>
      <small><SpecText text={[`hedef ${millesimal(target)}${groupMargin ? ` (%${millesimal(groupMargin / 100)})` : ""}`, `±${toleranceMillesimal}`, off ? "sapma" : ""].filter(Boolean).join(" · ")} /></small>
    </span>
  );
}

export function ProductList({ products, categories, query, category, state, order, rateKurus, margin }: {
  products: AdminProduct[]; categories: string[]; query: string; category: string; state: string; order: string;
  rateKurus: number | null; margin: number;
}) {
  const matching = products.filter((product) =>
    (!category || product.category === category) &&
    matchesCatalogQuery([product.name, product.category, product.material], query));
  const visible = matching.filter((product) => !Object.hasOwn(states, state) || states[state](product));
  if (Object.hasOwn(orders, order)) visible.sort(orders[order]);
  const filterLink = (next: string) => {
    const params = new URLSearchParams({ bolum: "urunler" });
    if (query) params.set("ara", query);
    if (category) params.set("kategori", category);
    if (next) params.set("durum", next);
    if (order) params.set("sirala", order);
    return `/panel?${params}`;
  };
  const back = filterLink(state).replace("/panel?", "");
  const totalStock = visible.reduce((sum, product) => sum + product.stock, 0);

  return (
    <section className={styles.card} aria-labelledby="products-title">
      <div className={styles.cardTop}>
        <div><h2 id="products-title">Ürünler ve stok</h2><p className={styles.hint}>Stoğu satırdan − / + ile veya adedi yazıp “Kaydet” ile güncelleyin. Değişiklik vitrine ve ikas’a hemen gider.</p>
          <p className={styles.liveNote}>Kâr, vitrin fiyatının güncel has altın kurunda saf altının üstüne kaç milyem eklediğidir; sayfa açıkken 15 saniyede bir yenilenir.</p></div>
        <Link className={styles.primary} href="/panel?urun=yeni">+ Yeni ürün ekle</Link>
      </div>
      <nav className={styles.chips} aria-label="Hızlı süzme">
        {quickFilters.map((filter) => {
          const count = filter.state ? matching.filter(states[filter.state]).length : matching.length;
          return (
            <Link key={filter.state} href={filterLink(filter.state)} aria-current={state === filter.state || (!filter.state && !Object.hasOwn(states, state)) ? "true" : undefined}
              data-warn={filter.warn && count > 0 ? "" : undefined}>
              {filter.label}<span>{count}</span>
            </Link>
          );
        })}
      </nav>
      <form className={styles.filters} action="/panel" method="get" role="search" aria-label="Ürünler">
        <input type="hidden" name="bolum" value="urunler" />
        <label>Ara<input name="ara" type="search" defaultValue={query} maxLength={80} placeholder="Ürün adı veya kategori" /></label>
        <label>Kategori<select name="kategori" defaultValue={category}><option value="">Tümü</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label>Durum<select name="durum" defaultValue={state}>
          <option value="">Tümü</option><option value="yayinda">Yayında</option><option value="taslak">Taslak</option>
          <option value="fotografsiz">Fotoğrafı yok</option><option value="fiyatsiz">Fiyatı yok</option>
          <option value="satista">Çevrimiçi satışta</option><option value="az-kalan">Az kalan</option><option value="tukenen">Tükenen</option>
          <option value="bekleyen">ikas’a gönderilecek</option>
        </select></label>
        <label>Sıralama<select name="sirala" defaultValue={order}>
          <option value="">Kategoriye göre</option><option value="yeni">En yeni</option><option value="eski">En eski</option>
          <option value="stok-az">Stok: azdan çoğa</option><option value="stok-cok">Stok: çoktan aza</option>
          <option value="fiyat-artan">Fiyat: artan</option><option value="fiyat-azalan">Fiyat: azalan</option>
        </select></label>
        <button className={styles.secondary}>Göster</button>
      </form>
      <PriceRefresher />
      <p className={styles.hint} role="status">{visible.length} ürün · toplam {totalStock.toLocaleString("tr-TR")} adet stok</p>
      <ul className={`${styles.list} ${styles.productRows}`}>
        {visible.map((product) => (
          <li key={product.id} data-alert={purchaseState(product) === "sold-out" ? "bad" : isLowStock(product) ? "warn" : "ok"}>
            <Thumb product={product} />
            <div className={styles.listText}>
              <strong>{product.name}</strong>
              <p><SpecText text={[product.category, formatSpecs(product)].filter(Boolean).join(" · ")} /></p>
              <p className={styles.badges}>
                <span data-on={product.published ? "" : undefined}>{product.published ? "Yayında" : "Taslak"}</span>
                {Boolean(product.onlineSale) && <span data-on={purchaseState(product) === "ready" || undefined}>{`Çevrimiçi · ${purchaseLabels[purchaseState(product)]}`}</span>}
                {product.bestSellerRank !== null && <span data-on="">Çok satan</span>}
                {!product.hasPhoto && <span>Fotoğraf yok</span>}
                {Boolean(product.withdrawalExempt) && <span>Cayma istisnası</span>}
              </p>
            </div>
            <div className={styles.priceCell}>
              <span className={styles.cellLabel}>Fiyat</span>
              <strong>{product.priceKurus === null ? "Fiyat yok" : formatPrice(product.priceKurus)}</strong>
              <MarkupCheck product={product} rateKurus={rateKurus} margin={margin} />
            </div>
            <StockControl product={product} back={back} />
            <div className={styles.rowActions}>
              <Link className={styles.secondary} href={`/panel?urun=${product.id}`} aria-label={`${product.name} ürününü düzenle`}>Düzenle</Link>
              <form action={togglePublished}>
                <input type="hidden" name="id" value={product.id} /><input type="hidden" name="published" value={product.published ? "0" : "1"} />
                <input type="hidden" name="back" value={back} />
                <SubmitButton className={styles.secondary} label={`${product.name}: ${product.published ? "taslağa al" : "yayımla"}`}>{product.published ? "Taslağa al" : "Yayımla"}</SubmitButton>
              </form>
              {Boolean(product.published) && <Link className={styles.secondary} href={`/urun/${product.id}`} aria-label={`${product.name} ürününü vitrinde gör`}>Vitrinde gör</Link>}
              {product.onlineSale ? null : (
                <form action={deleteProduct}>
                  <input type="hidden" name="id" value={product.id} /><input type="hidden" name="back" value={back} />
                  <SubmitButton className={styles.ghostDanger} label={`${product.name} ürününü sil`} confirm={`${product.name} kalıcı olarak silinsin mi? Fotoğrafları ve fiyat geçmişi de silinir.`}>Sil</SubmitButton>
                </form>
              )}
            </div>
          </li>
        ))}
      </ul>
      {visible.length === 0 && (
        <div className={styles.empty}>
          <p>Bu seçime uyan ürün yok.</p>
          <Link className={styles.secondary} href="/panel?bolum=urunler">Süzmeyi temizle</Link>
        </div>
      )}
      <p className={styles.hint}>Çevrimiçi satıştaki ürün listeden silinemez: önce düzenleme ekranında satıştan kaldırıp kaydedin.</p>
    </section>
  );
}

const percentText = (basisPoints: number) => (basisPoints / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });

export function ProductForm({ product, categories, missing, margin }: { product?: AdminProduct; categories: string[]; missing: boolean; margin: number }) {
  if (missing) return <section className={styles.card}><h2>Ürün bulunamadı</h2><Link className={styles.back} href="/panel?bolum=urunler">Ürünlere dön</Link></section>;
  return (
    <>
      <section className={styles.card} id="urun-formu">
        <Link className={styles.back} href="/panel?bolum=urunler">Ürünlere dön</Link>
        <div className={styles.cardTop}>
          <h2>{product ? "Ürünü düzenle" : "Yeni ürün"}</h2>
          {Boolean(product?.published) && <Link className={styles.secondary} href={`/urun/${product?.id}`}>Vitrinde gör</Link>}
        </div>
        {product && (
          <dl className={styles.facts}>
            <div><dt>Vitrin fiyatı</dt><dd>{product.priceKurus === null ? "Yok" : formatPrice(product.priceKurus)}</dd></div>
            <div><dt>Stok</dt><dd>{product.stock} adet</dd></div>
            <div><dt>Satış durumu</dt><dd className={styles.factText}>{stockStatus(product).text}</dd></div>
            <div><dt>Vitrin</dt><dd className={styles.factText}>{product.published ? "Yayında" : "Taslak"}</dd></div>
          </dl>
        )}
        <form action={saveProduct} className={styles.form}>
          <input type="hidden" name="id" value={product?.id ?? ""} />
          <input type="hidden" name="revision" value={product?.revision ?? 0} />
          <div className={styles.columns}>
            <label>Ürün adı<input name="name" defaultValue={product?.name} required maxLength={100} /></label>
            <CategoryPicker categories={categories} value={product?.category ?? ""} nameLimit={categoryNameLimit} />
          </div>
          <p className={styles.hint}><Link href="/panel?bolum=kategoriler">Kategorileri düzenle veya sil</Link></p>
          <label>Detaylı isim<input name="material" defaultValue={product?.material} maxLength={120} /></label>
          <label>Açıklama<textarea name="description" defaultValue={product?.description} rows={3} maxLength={1200} /></label>
          <label>Ürün özellikleri<textarea name="features" defaultValue={product?.features} rows={5} maxLength={3400} aria-describedby="features-help"
            placeholder={"Uzunluk: 2,3 cm\nEn: 1,5 cm\nÜrün çift olarak satılmaktadır"} /></label>
          <p id="features-help" className={styles.hint}>Her satıra bir özellik yazın, en fazla 20 satır. Altın ayarı ve ağırlık fiyat hesabından otomatik eklenir, burada tekrar yazmayın. Ürün sayfasında “Ürün özellikleri” altında maddeli görünür.</p>
          <fieldset>
            <legend>Fotoğraflar</legend>
            {product && product.photoIds.length > 0 && (
              <ul className={styles.photos}>
                {product.photoIds.map((photo, index) => (
                  <li key={photo}>
                    <Image unoptimized src={productPhotoUrl(product.id, photo, true)} alt={`${index + 1}. fotoğraf`} width={140} height={140} />
                    <label className={styles.check}><input type="radio" name="cover" value={photo} defaultChecked={index === 0} />Kapak</label>
                    <label className={styles.check}><input type="checkbox" name="removePhoto" value={photo} />Kaldır</label>
                  </li>
                ))}
              </ul>
            )}
            <PhotoPicker limit={productPhotoLimit} byteLimit={photoByteLimit} />
            <p id="photo-help" className={styles.hint}>En fazla {productPhotoLimit} fotoğraf. Kapak ilk görünür, üstüne gelince sıradaki üç kare gösterilir. Telefon fotoğrafı yeterli, kare çekim en iyi sonucu verir.</p>
          </fieldset>
          <fieldset>
            <legend>Fiyat hesabı</legend>
            <p className={styles.hint}>Fiyat hesaplanacaksa gram, ayar ve kâr türünü doldurun. Gram ve ayar vitrinde görünür, kâr görünmez. Ek milyem yoksa 0 yazın.</p>
            <div className={styles.columns}>
              <label>Gram<input name="grams" inputMode="decimal" defaultValue={product?.weightMilligrams == null ? "" : product.weightMilligrams / 1000} /></label>
              <PurityPicker value={product?.purityMillesimal ?? null} />
            </div>
            <ProfitPicker mode={product?.profitMode ?? "millesimal"} additional={product?.additionalMillesimal ?? null}
              margin={percentText(product?.marginBp ?? margin)} shopMargin={percentText(margin)} />
          </fieldset>
          <fieldset>
            <legend>Çevrimiçi satış</legend>
            <p className={styles.hint}>Açıkken ürün ikas’a gönderilir ve vitrinde “Satın al” düğmesi görünür. Ödeme ikas’ta alınır, fiyat yukarıdaki hesapla güncel tutulur. Bunun için fiyat alanları dolu olmalı.</p>
            <div className={styles.columns}>
              <label className={styles.check}><input name="onlineSale" type="checkbox" defaultChecked={product ? Boolean(product.onlineSale) : true} />ikas üzerinden çevrimiçi sat</label>
              <StockInput value={product?.stock ?? 1} limit={stockLimit} describedBy="stock-help" />
            </div>
            <p id="stock-help" className={styles.hint}>0 ile 999 arasında. Mağazada satılan parça olursa buradan düşürün. Stok 0 olan ürün vitrinde kalır; “Stokta yok” ve “En kısa zamanda yenisi gelecektir” yazısıyla, satın al düğmesi olmadan görünür.</p>
            <label className={styles.check}><input name="withdrawalExempt" type="checkbox" defaultChecked={Boolean(product?.withdrawalExempt)} aria-describedby="exempt-help" />Cayma hakkı istisnası (fiyatı altın piyasasına bağlı ürün)</label>
            <p id="exempt-help" className={styles.hint}>Yalnızca hukukçu bu ürün için onayladıktan sonra işaretleyin. İşaretli ürünün sayfasında “Satın al” düğmesinden ve ödeme adımından önce müşteriye cayma hakkının kullanılamayacağı yazılır.</p>
            {product && Boolean(product.onlineSale) && <p className={styles.hint} role="status">Durum: {purchaseLabels[purchaseState(product)]}{product.ikasError ? ` · Son hata: ${product.ikasError}` : ""}</p>}
          </fieldset>
          <label className={styles.check}><input name="published" type="checkbox" defaultChecked={Boolean(product?.published)} />Vitrinde yayımla</label>
          <label className={styles.check}><input name="bestSeller" type="checkbox" defaultChecked={product?.bestSellerRank != null} />Çok satanlarda göster</label>
          <div className={styles.saveBar}><SubmitButton>Ürünü kaydet</SubmitButton></div>
        </form>
      </section>
      {product && (
        <section className={styles.card}>
          <h2>Ürünü sil</h2>
          <p className={styles.hint}>Ürün, fotoğrafları ve fiyat geçmişi kalıcı olarak silinir. Geçici kaldırmak için taslağa al. Çevrimiçi satıştaki ürün silinmeden önce satıştan kaldırılıp kaydedilmeli.</p>
          <form action={deleteProduct}>
            <input type="hidden" name="id" value={product.id} />
            <SubmitButton className={styles.danger} confirm={`${product.name} kalıcı olarak silinsin mi?`}>Kalıcı olarak sil</SubmitButton>
          </form>
        </section>
      )}
    </>
  );
}
