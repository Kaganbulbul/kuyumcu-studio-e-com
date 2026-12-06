import Link from "next/link";
import type { AdminProduct } from "@/lib/catalog-store";
import { formatPrice } from "@/lib/format-price";
import { isLowStock, purchaseLabels, purchaseState } from "@/lib/purchase";
import { syncOnlineSale } from "./actions";
import { SubmitButton } from "./panel-controls";
import { Thumb } from "./panel-products";
import { istanbulTime } from "./panel-sections";
import styles from "./panel.module.css";

type SyncRun = { id: number; startedAt: string; mode: string; reason: string; sent: number; failed: number };

export function OnlineSaleSection({ products, runs, syncedAt, mode, keysPresent }: {
  products: AdminProduct[];
  runs: SyncRun[];
  syncedAt: Map<string, string | null>;
  mode: "test" | "live";
  keysPresent: boolean;
}) {
  const selling = products.filter((product) => product.onlineSale);
  const count = (state: ReturnType<typeof purchaseState>) => selling.filter((product) => purchaseState(product) === state).length;

  return (
    <>
      <section className={styles.card} aria-labelledby="sale-title">
        <h2 id="sale-title">Çevrimiçi satış</h2>
        <p className={styles.hint}>
          Sepet, ödeme ve siparişler ikas’ta yürür. Bu panel ürünleri, stoku ve altın kuruna bağlı fiyatı ikas’a gönderir.
          Vitrindeki fiyat ile ikas’taki fiyat aynı olmadıkça müşteri ödemeye yönlendirilmez.
        </p>
        <p className={styles.notice} data-info={mode === "test" || undefined} role="status">
          {mode === "test"
            ? <>Deneme modu: ikas’a bağlanılmadı, gerçek ödeme alınmaz. Gönderimler yalnızca burada kaydedilir. {keysPresent
              ? "ikas anahtarları eklendi, bağlantı bir sonraki adımda kurulacak."
              : "Bağlantı için ikas özel uygulama anahtarları gerekiyor."}</>
            : "ikas’a bağlı."}
        </p>
        <dl className={styles.facts}>
          <div><dt>Çevrimiçi satışta</dt><dd>{selling.length}</dd></div>
          <div><dt>Satışa hazır</dt><dd>{count("ready")}</dd></div>
          <div><dt>Gönderilmeyi bekleyen</dt><dd>{count("waiting")}</dd></div>
          <div><dt>Tükenen</dt><dd>{count("sold-out")}</dd></div>
        </dl>
        <form action={syncOnlineSale} className={styles.saveBar}>
          <SubmitButton>Şimdi eşitle</SubmitButton>
        </form>
        <p className={styles.hint}>Eşitleme kur değiştiğinde, ürün kaydedildiğinde ve yayın durumu değiştiğinde kendiliğinden yapılır.</p>
      </section>

      <section className={styles.card} aria-labelledby="sale-products-title">
        <h2 id="sale-products-title">Satıştaki ürünler</h2>
        {selling.length === 0 ? (
          <p>Henüz çevrimiçi satışta ürün yok. Ürün düzenleme ekranında “ikas üzerinden çevrimiçi sat” kutusunu işaretleyin.</p>
        ) : (
          <ul className={styles.list}>
            {selling.map((product) => {
              const state = purchaseState(product);
              const time = syncedAt.get(product.id);
              return (
                <li key={product.id}>
                  <Thumb product={product} />
                  <div className={styles.listText}>
                    <strong>{product.name}</strong>
                    <p>
                      Vitrin: {product.priceKurus === null ? "fiyat yok" : formatPrice(product.priceKurus)}
                      {" · "}ikas: {product.ikasPriceKurus === null ? "henüz gönderilmedi" : formatPrice(product.ikasPriceKurus)}
                      {" · "}Stok {product.stock}
                    </p>
                    <p className={styles.badges}>
                      <span data-on={state === "ready" || undefined}>{purchaseLabels[state]}</span>
                      {isLowStock(product) && <span data-tone="warn">{`Son ${product.stock} parça`}</span>}
                      {!product.published && <span>Taslak</span>}
                    </p>
                    {product.ikasError && <p role="alert">Son hata: {product.ikasError}</p>}
                    {time && <p>Son gönderim: <time dateTime={time}>{istanbulTime.format(new Date(time))}</time></p>}
                  </div>
                  <div className={styles.rowActions}>
                    <Link className={styles.secondary} href={`/panel?bolum=urunler&durum=satista#stok-${product.id}`} aria-label={`${product.name} stoğunu güncelle`}>Stok</Link>
                    <Link className={styles.secondary} href={`/panel?urun=${product.id}`} aria-label={`${product.name} ürününü düzenle`}>Düzenle</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={styles.card} aria-labelledby="sale-runs-title">
        <h2 id="sale-runs-title">Son gönderimler</h2>
        {runs.length === 0 ? <p>Henüz gönderim yapılmadı.</p> : (
          <ul className={styles.list}>
            {runs.map((run) => (
              <li key={run.id} className={styles.plainRow}>
                <div className={styles.listText}>
                  <strong>{run.reason}</strong>
                  <p>
                    <time dateTime={run.startedAt}>{istanbulTime.format(new Date(run.startedAt))}</time>
                    {" · "}{run.sent} ürün gönderildi{run.failed ? ` · ${run.failed} hata` : ""}
                    {run.mode === "test" ? " · Deneme" : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
