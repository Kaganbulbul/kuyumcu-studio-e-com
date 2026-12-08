"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addCategory, categoryNameLimit, changeBestSeller, deleteCatalogProduct, deleteCategory, deleteRequest, deleteSiteImage, getCustomMargin, getShopSettings,
  getSiteContent, listCategories, productPhotoLimit, saveCatalogProduct, saveCustomMargin, saveShopSettings, saveSiteContent, saveSiteImage, setProductPublished,
  updateProductStock,
} from "@/lib/catalog-store";
import { stockLimit } from "@/lib/purchase";
import { foldText } from "@/lib/catalog-filter";
import { parseMarginPercent } from "@/lib/pricing";
import { newCategoryOption } from "@/lib/categories";
import { readInstagramHandle } from "@/lib/shop-links";
import { isPanelSignedIn, signInToPanel, signOutOfPanel } from "@/lib/panel-auth";
import { guardedSignIn } from "@/lib/login-guard";
import { photoByteLimit, prepareProductPhoto, prepareSiteImage } from "@/lib/photo-upload";
import { notifyShop } from "@/lib/whatsapp-notify";
import { syncIkas, syncIkasQuietly } from "@/lib/ikas-sync";
import { assistantReplyLimit, campaignIcons, campaignMessageLimit, campaignTargets } from "@/lib/site-content";

/** At most this many lines under "Ürün özellikleri". */
const featureLineLimit = 20;

function text(form: FormData, name: string) {
  const field = form.get(name);
  return typeof field === "string" ? field.trim() : "";
}

function refreshStorefront() {
  revalidatePath("/", "layout");
}

async function requirePanel() {
  if (!(await isPanelSignedIn())) redirect("/panel");
}

function categoryName(value: string) {
  const name = value.replace(/\s+/g, " ").trim();
  return name && name.length <= categoryNameLimit && name !== newCategoryOption ? name : "";
}

export async function createCategory(form: FormData) {
  await requirePanel();
  const name = categoryName(text(form, "name"));
  if (!name) redirect("/panel?bolum=kategoriler&notice=category-invalid");
  if (!(await addCategory(name))) redirect("/panel?bolum=kategoriler&notice=category-exists");
  refreshStorefront();
  redirect("/panel?bolum=kategoriler&notice=category-saved");
}

export async function removeCategory(form: FormData) {
  await requirePanel();
  const result = await deleteCategory(text(form, "name"));
  if (result === "in-use") redirect("/panel?bolum=kategoriler&notice=category-in-use");
  refreshStorefront();
  redirect("/panel?bolum=kategoriler&notice=category-deleted");
}

function productId(form: FormData) {
  const id = text(form, "id");
  if (!/^[a-z0-9-]{1,64}$/.test(id)) redirect("/panel");
  return id;
}

export async function login(form: FormData) {
  const candidate = form.get("password");
  const result = await guardedSignIn("panel", async () =>
    typeof candidate === "string" && candidate.length <= 256 && await signInToPanel(candidate));
  if (result === "locked") redirect("/panel?notice=login-locked");
  if (result !== "ok") redirect("/panel?notice=login");
  redirect("/panel");
}

export async function logout() {
  await signOutOfPanel();
  redirect("/panel");
}

function safeWebsite(value: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.origin;
  } catch {
    return null;
  }
  return null;
}

export async function saveSettings(form: FormData) {
  await requirePanel();
  const whatsapp = text(form, "whatsapp").replace(/[+\s()-]/g, "");
  const address = text(form, "address");
  const website = safeWebsite(text(form, "website"));
  const phone = text(form, "phone");
  const email = text(form, "email");
  const legalName = text(form, "legalName");
  const instagram = readInstagramHandle(text(form, "instagram"));
  if ((whatsapp && !/^[1-9]\d{7,14}$/.test(whatsapp)) || address.length > 300 || website === null ||
      (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      email.length > 120 || legalName.length > 200 || instagram === null) {
    redirect("/panel?bolum=magaza&notice=settings-invalid");
  }
  await saveShopSettings({ whatsapp, address, website, phone, email, legalName, instagram });
  refreshStorefront();
  redirect("/panel?bolum=magaza&notice=settings-saved");
}

export async function saveMargin(form: FormData) {
  await requirePanel();
  const marginBasisPoints = parseMarginPercent(text(form, "margin"));
  if (marginBasisPoints === undefined) redirect("/panel?bolum=fiyat&notice=margin-invalid");
  await saveCustomMargin(marginBasisPoints);
  await syncIkasQuietly("Kâr payı değişti");
  refreshStorefront();
  redirect("/panel?bolum=fiyat&notice=margin-saved");
}

async function readPhotos(form: FormData) {
  const files = form.getAll("photos").filter((file): file is File => file instanceof File && file.size > 0);
  if (files.length > productPhotoLimit || files.some((file) => file.size > photoByteLimit)) throw new RangeError("Fotoğraf");
  const add = [];
  for (const file of files) add.push(await prepareProductPhoto(new Uint8Array(await file.arrayBuffer())));
  const cover = text(form, "cover");
  return { add, remove: form.getAll("removePhoto").map(Number), cover: cover ? Number(cover) : null };
}

export async function saveProduct(form: FormData) {
  await requirePanel();
  const id = text(form, "id") || undefined;
  if (id && !/^[a-z0-9-]{1,64}$/.test(id)) redirect("/panel");
  const revision = Number(text(form, "revision"));
  const editor = id ? `/panel?urun=${encodeURIComponent(id)}&` : "/panel?urun=yeni&";
  const name = text(form, "name");
  let category = text(form, "category");
  const material = text(form, "material");
  const description = text(form, "description");
  const grams = text(form, "grams").replace(",", ".");
  const purity = text(form, "purity");
  // Left out, the product keeps its profit type. The percentage adds no millesimal; the shop-wide rate does the work.
  const profitField = text(form, "profitMode");
  const profitMode = profitField === "percent" || profitField === "millesimal" ? profitField : undefined;
  const additional = profitMode === "percent" ? "0" : text(form, "additional");
  // The product's own rate; the shop-wide rate itself is not stored, so it keeps following that rate.
  const ownMargin = profitMode === "percent" && form.has("productMargin") ? parseMarginPercent(text(form, "productMargin")) : undefined;
  if (profitMode === "percent" && form.has("productMargin") && ownMargin === undefined) redirect(editor + "notice=margin-invalid#urun-formu");
  const shopMargin = await getCustomMargin();
  const marginBp = profitMode === "millesimal" ? null : ownMargin === undefined ? undefined : ownMargin === shopMargin ? null : ownMargin;
  const hasInputs = Boolean(grams || purity || (profitMode !== "percent" && additional));
  const [wholeGrams, decimals = ""] = grams.split(".");
  const weightMilligrams = Number(wholeGrams) * 1000 + Number(decimals.padEnd(3, "0"));
  const purityMillesimal = Number(purity);
  const additionalMillesimal = Number(additional);
  // One detail per line; blank lines dropped. Left out of the form, the saved details stay.
  const featureLines = text(form, "features").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const features = form.has("features") ? featureLines.join("\n") : undefined;
  const onlineSale = form.has("onlineSale");
  const withdrawalExempt = form.has("withdrawalExempt");
  const stockText = text(form, "stock") || "0";
  const stock = Number(stockText);

  if (category === newCategoryOption) {
    const created = categoryName(text(form, "newCategory"));
    if (!created) redirect(editor + "notice=category-invalid#urun-formu");
    // Picking an existing name again reuses that category.
    category = (await addCategory(created)) ?? (await listCategories()).find((existing) => foldText(existing) === foldText(created)) ?? "";
    refreshStorefront();
  }
  if (featureLines.length > featureLineLimit || featureLines.some((line) => line.length > 160)) {
    redirect(editor + "notice=features-invalid#urun-formu");
  }
  if (!name || name.length > 100 || !(await listCategories()).includes(category) || material.length > 120 ||
      description.length > 1200 || !Number.isSafeInteger(revision) || revision < 0) {
    redirect(editor + "notice=invalid#urun-formu");
  }
  if (hasInputs && (
    !/^\d{1,5}(?:\.\d{1,3})?$/.test(grams) || weightMilligrams <= 0 ||
    !/^\d{1,4}$/.test(purity) || purityMillesimal < 1 || purityMillesimal > 1000 ||
    !/^\d{1,4}$/.test(additional) || additionalMillesimal > 1000
  )) {
    redirect(editor + "notice=pricing#urun-formu");
  }
  if (!/^\d{1,3}$/.test(stockText) || (onlineSale && !hasInputs)) {
    redirect(editor + "notice=sale-invalid#urun-formu");
  }

  let savedId;
  try {
    savedId = await saveCatalogProduct(id, revision, {
      name, category, material, description, photos: await readPhotos(form), published: form.has("published"),
      pricing: hasInputs ? { weightMilligrams, purityMillesimal, additionalMillesimal } : null, profitMode, features, marginBp,
      sale: { online: onlineSale, stock, withdrawalExempt },
    });
  } catch {
    redirect(editor + "notice=photo#urun-formu");
  }
  if (!savedId) redirect(editor + "notice=conflict#urun-formu");
  await changeBestSeller(savedId, form.has("bestSeller") ? "add" : "remove");
  await syncIkasQuietly("Ürün kaydedildi");
  refreshStorefront();
  redirect(`/panel?urun=${savedId}&notice=saved`);
}

// List actions return to the same section with the same filters. Only known parameters are kept.
const listSections = new Set(["urunler", "ozet", "satis"]);
const listFilters = ["ara", "kategori", "durum", "sirala"];

function listPath(form: FormData, notice: string, anchor = "") {
  const from = new URLSearchParams(text(form, "back"));
  const section = from.get("bolum") ?? "";
  const next = new URLSearchParams({ bolum: listSections.has(section) ? section : "urunler" });
  for (const name of listFilters) {
    const value = from.get(name);
    if (value && value.length <= 80) next.set(name, value);
  }
  next.set("notice", notice);
  return `/panel?${next}${anchor}`;
}

export async function togglePublished(form: FormData) {
  await requirePanel();
  await setProductPublished(productId(form), text(form, "published") === "1");
  await syncIkasQuietly("Yayın durumu değişti");
  refreshStorefront();
  redirect(listPath(form, "published"));
}

/** Sets the stock ("stock" field) or moves it by one ("change" is +1 or -1). */
export async function changeStock(form: FormData) {
  await requirePanel();
  const id = productId(form);
  const change = text(form, "change");
  const value = text(form, "stock");
  let update: { set: number } | { delta: number };
  if (change === "+1" || change === "-1") update = { delta: Number(change) };
  else if (/^\d{1,3}$/.test(value) && Number(value) <= stockLimit) update = { set: Number(value) };
  else redirect(listPath(form, "stock-invalid", `#stok-${id}`));
  if (await updateProductStock(id, update, stockLimit) === undefined) redirect(listPath(form, "stock-invalid"));
  await syncIkasQuietly("Stok değişti");
  refreshStorefront();
  // Success returns to the top, where the notice shows; errors stay on the product row.
  redirect(listPath(form, "stock-saved"));
}

export async function deleteProduct(form: FormData) {
  await requirePanel();
  const id = productId(form);
  if (await deleteCatalogProduct(id) === "listed") redirect(`/panel?urun=${id}&notice=delete-listed`);
  refreshStorefront();
  redirect(text(form, "back") ? listPath(form, "deleted") : "/panel?bolum=urunler&notice=deleted");
}

export async function updateBestSeller(form: FormData) {
  await requirePanel();
  const change = text(form, "change");
  if (change !== "add" && change !== "remove" && change !== "up" && change !== "down") redirect("/panel?bolum=cok-satanlar");
  await changeBestSeller(productId(form), change);
  refreshStorefront();
  redirect("/panel?bolum=cok-satanlar&notice=content-saved");
}

export async function saveBestSellers(form: FormData) {
  await requirePanel();
  const title = text(form, "title");
  const note = text(form, "note");
  if (!title || title.length > 60 || note.length > 160) redirect("/panel?bolum=cok-satanlar&notice=content-invalid");
  await saveSiteContent("bestSellers", { active: form.has("active"), title, note });
  refreshStorefront();
  redirect("/panel?bolum=cok-satanlar&notice=content-saved");
}

export async function saveCampaign(form: FormData) {
  await requirePanel();
  const messages = form.getAll("message").map((item) => String(item).trim()).filter(Boolean);
  const target = text(form, "target");
  const startsOn = text(form, "startsOn");
  const endsOn = text(form, "endsOn");
  const color = text(form, "color").toLowerCase();
  const icon = text(form, "icon");
  const active = form.has("active");
  const validDay = (day: string) => !day || (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)));
  if (messages.length > campaignMessageLimit || messages.some((item) => item.length > 120) ||
      (active && messages.length === 0) || !campaignTargets(await listCategories()).some((item) => item.value === target) ||
      !/^#[0-9a-f]{6}$/.test(color) || (icon && !Object.hasOwn(campaignIcons, icon)) || !validDay(startsOn) || !validDay(endsOn) || (startsOn && endsOn && startsOn > endsOn)) {
    redirect("/panel?bolum=kampanya&notice=campaign-invalid");
  }
  await saveSiteContent("campaign", { active, messages, target, startsOn, endsOn, color, icon });
  refreshStorefront();
  redirect("/panel?bolum=kampanya&notice=content-saved");
}

export async function saveHero(form: FormData) {
  await requirePanel();
  const [kicker, title, emphasis, description, button, imageAlt] = ["kicker", "title", "emphasis", "description", "button", "imageAlt"]
    .map((name) => text(form, name));
  if (!title || kicker.length > 60 || title.length > 60 || emphasis.length > 60 || description.length > 300 || imageAlt.length > 120 ||
      !button || button.length > 40) {
    redirect("/panel?bolum=vitrin&notice=content-invalid");
  }
  const previous = (await getSiteContent()).hero.imageId;
  let imageId = form.has("removeImage") ? null : previous;
  const file = form.get("image");
  if (file instanceof File && file.size > 0) {
    try {
      if (file.size > photoByteLimit) throw new RangeError("Fotoğraf boyutu");
      imageId = await saveSiteImage(await prepareSiteImage(new Uint8Array(await file.arrayBuffer())));
    } catch {
      redirect("/panel?bolum=vitrin&notice=photo");
    }
  }
  await saveSiteContent("hero", { kicker, title, emphasis, description, button, imageId, imageAlt });
  if (previous !== null && previous !== imageId) await deleteSiteImage(previous);
  refreshStorefront();
  redirect("/panel?bolum=vitrin&notice=content-saved");
}

export async function saveAssistant(form: FormData) {
  await requirePanel();
  const list = (name: string) => form.getAll(name).map((item) => String(item).trim());
  const questions = list("question");
  const keywords = list("keywords");
  const answers = list("answer");
  const replies = questions.map((question, index) => ({ question, keywords: keywords[index] ?? "", answer: answers[index] ?? "" }))
    .filter((reply) => reply.question || reply.answer);
  const greeting = text(form, "greeting");
  const fallback = text(form, "fallback");
  if (!greeting || greeting.length > 300 || !fallback || fallback.length > 300 || replies.length > assistantReplyLimit ||
      replies.some((reply) => !reply.question || !reply.answer || reply.question.length > 80 ||
        reply.keywords.length > 200 || reply.answer.length > 500)) {
    redirect("/panel?bolum=whatsapp&notice=assistant-invalid");
  }
  await saveSiteContent("assistant", { active: form.has("active"), greeting, replies, fallback });
  refreshStorefront();
  redirect("/panel?bolum=whatsapp&notice=content-saved");
}

export async function removeRequest(form: FormData) {
  await requirePanel();
  const id = Number(text(form, "id"));
  if (Number.isSafeInteger(id)) await deleteRequest(id);
  redirect("/panel?bolum=talepler&notice=request-deleted");
}

export async function sendTestNotice() {
  await requirePanel();
  const status = await notifyShop((await getShopSettings()).whatsapp, "Deneme ziyaretçisi", "deneme ürünü");
  redirect(`/panel?bolum=talepler&notice=notice-${status}`);
}

export async function syncOnlineSale() {
  await requirePanel();
  let result;
  try {
    result = await syncIkas("Panelden eşitlendi");
  } catch {
    redirect("/panel?bolum=satis&notice=sync-failed");
  }
  refreshStorefront();
  redirect(`/panel?bolum=satis&notice=${result.failed ? "sync-partial" : "synced"}`);
}
