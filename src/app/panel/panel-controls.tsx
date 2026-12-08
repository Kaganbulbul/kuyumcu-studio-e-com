"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useSearchParams } from "next/navigation";
import { newCategoryOption } from "@/lib/categories";
import { campaignIcons, campaignTextColor, type Campaign } from "@/lib/site-content";
import styles from "./panel.module.css";

export function SubmitButton({ children, className = styles.primary, confirm, label, pendingText = "Kaydediliyor…" }: {
  children: ReactNode;
  className?: string;
  confirm?: string;
  label?: string;
  /** Short buttons such as − and + keep their size while the form is sent. */
  pendingText?: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} aria-disabled={pending} aria-label={label} onClick={(event) => {
      if (pending || (confirm && !window.confirm(confirm))) event.preventDefault();
    }}>
      {pending ? pendingText : children}
    </button>
  );
}

/** Stock field of the product form with − and + buttons; typing still works. */
export function StockInput({ value, limit, describedBy }: { value: number; limit: number; describedBy?: string }) {
  const [stock, setStock] = useState(String(value));
  const current = /^\d{1,3}$/.test(stock) ? Number(stock) : null;
  const step = (delta: number) => setStock(String(Math.min(limit, Math.max(0, (current ?? 0) + delta))));
  return (
    <div className={styles.stockField}>
      <span id="stock-label">Stok adedi</span>
      <div className={styles.stepper}>
        <button type="button" className={styles.stepButton} aria-label="Stoğu bir azalt" disabled={current === 0} onClick={() => step(-1)}>−</button>
        <input name="stock" inputMode="numeric" pattern="\d{1,3}" required value={stock} onChange={(event) => setStock(event.target.value.trim())}
          aria-labelledby="stock-label" aria-describedby={describedBy} {...stockValidity(limit)} />
        <button type="button" className={styles.stepButton} aria-label="Stoğu bir artır" disabled={current === limit} onClick={() => step(1)}>+</button>
      </div>
    </div>
  );
}

// Hosts such as Vercel (about 4.5 MB) and Netlify (about 6 MB) cap each request, so photos are shrunk in the
// browser first. The server still re-encodes them, so this only drops pixels it would drop anyway.
const uploadByteLimit = 4_000_000;
const preparing = "Fotoğraflar hazırlanıyor, lütfen bekleyin.";

async function shrinkPhoto(file: File, maxSide: number) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) throw new Error("Fotoğraf");
  // Keep the original when it is already smaller.
  return blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
}

/** Shrinks the chosen photos in place. Returns an error message, or "" when the files are ready. */
async function preparePhotos(input: HTMLInputElement, maxSide: number, byteLimit: number) {
  const files = [...input.files ?? []];
  if (files.some((file) => file.size > byteLimit)) return "Bir fotoğraf 8 MB’yi geçmemeli.";
  // Submitting is blocked while the photos are being prepared.
  input.setCustomValidity(preparing);
  try {
    const shrunk = await Promise.all(files.map((file) => shrinkPhoto(file, maxSide)));
    if (shrunk.reduce((sum, file) => sum + file.size, 0) > uploadByteLimit) return "Fotoğraflar birlikte çok büyük. Daha az fotoğraf seçin.";
    const transfer = new DataTransfer();
    shrunk.forEach((file) => transfer.items.add(file));
    input.files = transfer.files;
    return "";
  } catch {
    return "Fotoğraf okunamadı. JPEG, PNG veya WebP seçin.";
  } finally {
    input.setCustomValidity("");
  }
}

export function PhotoPicker({ limit, byteLimit }: { limit: number; byteLimit: number }) {
  const [names, setNames] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  return (
    <>
      <label>Yeni fotoğraf ekle
        <input name="photos" type="file" multiple accept="image/jpeg,image/png,image/webp" aria-describedby="photo-help" onChange={async (event) => {
          const input = event.currentTarget;
          const files = [...input.files ?? []];
          if (files.length > limit) {
            setProblem(`En fazla ${limit} fotoğraf ekleyebilirsin.`);
            input.value = "";
            setNames([]);
            return;
          }
          setProblem(files.length ? preparing : "");
          const error = await preparePhotos(input, 1600, byteLimit);
          setProblem(error);
          if (error) input.value = "";
          setNames(error ? [] : files.map((file) => file.name));
        }} />
      </label>
      {names.length > 0 && <p>Seçilen: {names.join(", ")}</p>}
      {problem && <p role={problem === preparing ? "status" : "alert"}>{problem}</p>}
    </>
  );
}

export function ImagePicker({ byteLimit }: { byteLimit: number }) {
  const [problem, setProblem] = useState("");
  return (
    <>
      <label>Yeni fotoğraf<input name="image" type="file" accept="image/jpeg,image/png,image/webp" onChange={async (event) => {
        const input = event.currentTarget;
        setProblem(input.files?.length ? preparing : "");
        const error = await preparePhotos(input, 2000, byteLimit);
        setProblem(error);
        if (error) input.value = "";
      }} /></label>
      {problem && <p role={problem === preparing ? "status" : "alert"}>{problem}</p>}
    </>
  );
}

export function CampaignPreview({ initial, children }: { initial: Campaign; children: ReactNode }) {
  const [{ messages, color, icon }, setPreview] = useState({ messages: initial.messages, color: initial.color, icon: initial.icon });
  return (
    <div onInput={(event) => {
      const form = event.currentTarget.querySelector("form");
      if (!form) return;
      const fields = new FormData(form);
      setPreview({
        messages: fields.getAll("message").map(String).filter((item) => item.trim()),
        color: String(fields.get("color")), icon: String(fields.get("icon")),
      });
    }}>
      <p className={styles.previewLabel}>Önizleme</p>
      <div className={styles.preview} style={{ background: color, color: campaignTextColor(color) }}>
        {(messages.length ? messages : ["Duyuru metni yaz"]).map((message, index) => (
          <p key={index}>{campaignIcons[icon] && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={campaignIcons[icon].path} /></svg>}{message}</p>
        ))}
      </div>
      {children}
    </div>
  );
}

/** Category select with a "new category" choice that asks for the name right there. */
const purityChoices = [333, 585, 916];
const manualPurity = "elle";

/** Common gold purities, or any other value typed by hand. Empty means the product has no price. */
export function PurityPicker({ value }: { value: number | null }) {
  const initial = value === null ? "" : purityChoices.includes(value) ? String(value) : manualPurity;
  const [choice, setChoice] = useState(initial);
  return (
    <div className={styles.categoryPicker}>
      <label>Ayar milyemi<select name={choice === manualPurity ? undefined : "purity"} value={choice} onChange={(event) => setChoice(event.target.value)}>
        <option value="">Seçin</option>
        {purityChoices.map((purity) => <option key={purity} value={purity}>{purity}</option>)}
        <option value={manualPurity}>Elle yaz</option>
      </select></label>
      {choice === manualPurity && (
        <label>Milyem<input name="purity" inputMode="numeric" pattern="\d{1,4}" required defaultValue={value ?? ""} placeholder="Örneğin 750" autoFocus={initial !== manualPurity} /></label>
      )}
    </div>
  );
}

export function CategoryPicker({ categories, value, nameLimit }: { categories: string[]; value: string; nameLimit: number }) {
  const [creating, setCreating] = useState(false);
  return (
    <div className={styles.categoryPicker}>
      <label>Kategori<select name="category" defaultValue={value} required onChange={(event) => setCreating(event.target.value === newCategoryOption)}>
        <option value="" disabled>Kategori seçin</option>
        {categories.map((category) => <option key={category}>{category}</option>)}
        <option value={newCategoryOption}>+ Yeni kategori ekle</option>
      </select></label>
      {creating && (
        <label>Yeni kategori adı<input name="newCategory" required maxLength={nameLimit} placeholder="Örneğin Halhal" autoFocus aria-describedby="new-category-help" /></label>
      )}
      {creating && <p id="new-category-help" className={styles.hint}>Ürünü kaydettiğinde kategori de oluşur ve vitrinde görünür.</p>}
    </div>
  );
}

/** Profit of a product: a percentage (the shop-wide rate unless changed here) or millesimal typed here. */
export function ProfitPicker({ mode, additional, margin, shopMargin }: {
  mode: "percent" | "millesimal"; additional: number | null; margin: string; shopMargin: string;
}) {
  const [current, setCurrent] = useState(mode);
  return (
    <div className={styles.profitPicker}>
      <fieldset className={styles.profitChoices}>
        <legend>Kâr türü</legend>
        <label className={styles.check}>
          <input type="radio" name="profitMode" value="percent" checked={current === "percent"} onChange={() => setCurrent("percent")} />
          Yüzde
        </label>
        <label className={styles.check}>
          <input type="radio" name="profitMode" value="millesimal" checked={current === "millesimal"} onChange={() => setCurrent("millesimal")} />
          Ek milyem
        </label>
      </fieldset>
      {current === "millesimal" ? (
        <label>Ek milyem<input name="additional" inputMode="numeric" defaultValue={additional ?? ""} placeholder="Örneğin 300" /></label>
      ) : (
        <>
          <label>Kâr yüzdesi (%)
            <input name="productMargin" inputMode="decimal" defaultValue={margin} required maxLength={6}
              pattern="\s*%?\s*\d{1,2}([.,]\d{1,2})?\s*" aria-describedby="product-margin-help" />
          </label>
          <p id="product-margin-help" className={styles.hint}>
            {`Fiyat = gram × ayar × has altın kuru + yüzde. 0 ile 20 arasında, örneğin 3 veya 2,5. Mağaza oranında (%${shopMargin}) bırakırsanız Kur ve fiyat bölümünde oran değişince bu ürün de değişir.`}
          </p>
        </>
      )}
    </div>
  );
}

/** The browser's own "Lütfen istenen biçimi eşleştirin" does not say what is allowed; this does. */
function stockValidity(limit: number) {
  return {
    onInvalid: (event: FormEvent<HTMLInputElement>) => event.currentTarget.setCustomValidity(`Stok adedi 0 ile ${limit} arasında bir tam sayı olmalı.`),
    onInput: (event: FormEvent<HTMLInputElement>) => event.currentTarget.setCustomValidity(""),
  };
}

/** Stock count in the product list: a typed count saved with its own "Kaydet". */
export function StockCountInput({ value, limit, label }: { value: number; limit: number; label: string }) {
  return <input name="stock" inputMode="numeric" pattern="\d{1,3}" required defaultValue={value} aria-label={label} {...stockValidity(limit)} />;
}

/**
 * Takes the one-time notice ("Stok güncellendi…") out of the address once it is shown,
 * so reloading the page or the 15-second refresh does not show it again.
 */
/** Notices that bring the page back to the top so the shop sees the success message first. */
const topNotices = new Set(["saved", "stock-saved"]);

export function NoticeCleaner() {
  const notice = useSearchParams().get("notice");
  useEffect(() => {
    if (!notice) return;
    if (topNotices.has(notice)) window.scrollTo({ top: 0, behavior: "instant" });
    const url = new URL(window.location.href);
    url.searchParams.delete("notice");
    // null, not history.state: Next.js ignores its own state and would put the notice back on the next refresh.
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [notice]);
  return null;
}
