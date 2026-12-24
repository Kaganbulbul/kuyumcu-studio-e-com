import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";
import { applyCatalogQuote, clearLoginFailures, getSiteContent, recordQuoteFailure } from "../src/lib/catalog-store.ts";
import { evaluatePrice, liveMarkupMillesimal, targetMarkupMillesimal } from "../src/lib/pricing.ts";
import { safeReturnPath } from "../src/lib/site-gate.ts";

// Live markup: a fresh price reads back as its own markup; a group margin adds on the gold content.
{
  const quote = 6_291_600;
  const crafted = evaluatePrice({ weightMilligrams: 4440, purityMillesimal: 585, additionalMillesimal: 300, quoteKurusPerGram: quote });
  assert.ok(Math.abs(liveMarkupMillesimal(crafted.priceKurus, 4440, 585, quote) - 300) < 0.1);
  assert.equal(targetMarkupMillesimal(585, 300, 0), 300);
  const gram = evaluatePrice({ weightMilligrams: 1000, purityMillesimal: 995, additionalMillesimal: 0, quoteKurusPerGram: quote, marginBasisPoints: 300 });
  assert.ok(Math.abs(liveMarkupMillesimal(gram.priceKurus, 1000, 995, quote) - 29.85) < 0.1);
  assert.ok(Math.abs(targetMarkupMillesimal(995, 0, 300) - 29.85) < 1e-9);
}

// The sign-in page only returns to this site.
assert.equal(safeReturnPath("/panel?bolum=fiyat"), "/panel?bolum=fiyat");
for (const path of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/.//evil.com", "https://evil.com", null]) {
  assert.equal(safeReturnPath(path), "/");
}

const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const address = probe.address();
assert.ok(address && typeof address !== "string");
const port = String(address.port);
await new Promise<void>((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
const cwd = fileURLToPath(new URL("../", import.meta.url));
const testDirectory = mkdtempSync(join(tmpdir(), "kuyumcu-panel-"));
process.env.KUYUMCU_DB_PATH = join(testDirectory, "catalog.sqlite");
const password = randomBytes(24).toString("base64url");
const origin = "http://127.0.0.1:" + port;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port], {
  cwd, env: { ...process.env, WHATSAPP_TOKEN: "", KUYUMCU_ADMIN_PASSWORD: password, KUYUMCU_VISIT_QUOTES: "off" }, stdio: ["ignore", "inherit", "inherit"],
});
const serverClosed = once(server, "close");
let cookie = "";
const devClient = /webpack-hmr|next-devtools|hmr-client|__nextHmrInitialVersion/i;
const formAction = (html: string) => html.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
async function get(path: string, signed = false) {
  return fetch(origin + path, { headers: signed ? { cookie } : undefined, signal: AbortSignal.timeout(5000) });
}
async function submit(html: string, fieldName: string, form: FormData, signed = true) {
  const forms = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(item=>item[0]);
  const formHtml = forms.find(item => item.includes('name="' + fieldName + '"'));
  assert.ok(formHtml, "Form: " + fieldName);
  const action = formHtml.match(/name="(\$ACTION_ID_[^"]+)"/);
  assert.ok(action, "Action ID: " + fieldName);
  form.set(action[1], "");
  return fetch(origin + "/panel", {
    method: "POST", headers: { origin, ...(signed ? {cookie} : {}) },
    body: form, redirect: "manual", signal: AbortSignal.timeout(5000),
  });
}
const formWith = (fields: Record<string, string | number>) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, String(value));
  return form;
};
type PublishedProduct = { id: string; name: string; category: string; priceKurus: number | null; hasPhoto: boolean; photoIds: number[]; bestSellerRank: number | null };
// Each call looks like a new visitor, so the 20-a-minute limit on the public list does not trip.
let visitor = 0;
const products = async (): Promise<PublishedProduct[]> => (await (await fetch(origin + "/api/products", {
  headers: { "x-forwarded-for": `10.0.0.${++visitor % 250}` }, signal: AbortSignal.timeout(5000),
})).json()).products;
const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#c9a14a" } }).png().toBuffer();
try {
  for (let i=0; i<30; i++) {
    if (await get("/api/health").then(r=>r.ok).catch(()=>false)) break;
    if (server.exitCode !== null) throw new Error("Sunucu başlatılamadı");
    await wait(200);
  }
  await applyCatalogQuote(610000, "2026-11-30T00:00:01.000Z");
  const publicPanel = await (await get("/panel")).text();
  assert.ok(publicPanel.includes("Kuyumcu girişi"));
  assert.ok(!publicPanel.includes("İnce halka"));
  const wrong = await submit(publicPanel, "password", formWith({password:"incorrect"}), false);
  assert.equal(wrong.status,303);
  assert.match(wrong.headers.get("location") ?? "",/notice=login/);
  assert.equal(wrong.headers.get("set-cookie"),null);
  // The limit is 10 and one try is used, so of 40 parallel wrong passwords only 9 may be checked.
  const burst = await Promise.all(Array.from({ length: 40 }, () => submit(publicPanel, "password", formWith({password:"incorrect"}), false)));
  const burstNotices = burst.map(response => response.headers.get("location") ?? "");
  assert.equal(burstNotices.filter(location => location.endsWith("notice=login")).length, 9);
  assert.equal(burstNotices.filter(location => location.endsWith("notice=login-locked")).length, 31);
  // Even the right password waits once locked; then the test starts afresh.
  assert.match((await submit(publicPanel, "password", formWith({password}), false)).headers.get("location") ?? "", /notice=login-locked/);
  for (const ip of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "local"]) await clearLoginFailures(`panel:${ip}`);
  const login = await submit(publicPanel, "password", formWith({password}), false);
  assert.equal(login.status,303);
  const cookieHeader = login.headers.get("set-cookie");
  assert.match(cookieHeader ?? "", /HttpOnly/i);
  assert.ok(cookieHeader);
  cookie = cookieHeader.split(";")[0];
  const editor = await (await get("/panel?urun=yeni", true)).text();
  assert.ok(editor.includes("Yeni ürün"));

  const fields = { id:"", revision:0, name:"Geçici Test Yüzüğü", category:"Yüzük", material:"Altın", description:"Test", grams:"7", purity:"916", additional:"300" };
  const unauthorized = await submit(editor, "grams", formWith(fields), false);
  assert.equal(unauthorized.status,303);
  assert.equal(unauthorized.headers.get("location"),"/panel");
  assert.equal((await products()).length,22);

  const draft = formWith(fields);
  const cover = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#c9a14a" } }).png().toBuffer();
  draft.append("photos", new Blob([cover], {type:"image/png"}), "test.png");
  draft.append("photos", new Blob([png], {type:"image/png"}), "ikinci.png");
  const saveDraft = await submit(editor, "grams", draft);
  assert.equal(saveDraft.status,303);
  const draftLocation = saveDraft.headers.get("location");
  assert.ok(draftLocation);
  const id = new URL(draftLocation, origin).searchParams.get("urun");
  assert.ok(id);
  assert.match(id,/^[0-9a-f-]{36}$/);
  assert.equal((await get("/urun/" + id)).status,404);
  assert.equal((await get("/urun-fotografi/" + id)).status,404);
  const privatePhoto = await get("/urun-fotografi/" + id, true);
  assert.equal(privatePhoto.headers.get("content-type"),"image/webp");
  assert.match(privatePhoto.headers.get("cache-control") ?? "",/no-store/);
  const privateMobile = await get(`/urun-fotografi/${id}?boyut=orta`, true);
  assert.equal(privateMobile.status, 200);
  assert.match(privateMobile.headers.get("cache-control") ?? "", /no-store/);
  assert.equal((await get(`/urun-fotografi/${id}?boyut=orta`)).status, 404);

  const update = await (await get("/panel?urun=" + id, true)).text();
  const publishFields = {...fields,id,revision:1,published:"on"};
  const savePublish = await submit(update,"grams",formWith(publishFields));
  assert.equal(savePublish.status,303);
  assert.match(savePublish.headers.get("location") ?? "",/notice=saved/);
  const item = (await products()).find(p=>p.id===id);
  assert.ok(item);
  assert.equal(item.priceKurus,5192320);
  assert.equal(item.hasPhoto,true);
  assert.equal(item.photoIds.length,2);
  const namedPhoto = await get(`/urun-fotografi/${id}?foto=${item.photoIds[1]}&boyut=kucuk`);
  assert.equal(namedPhoto.status,200);
  assert.match(namedPhoto.headers.get("cache-control") ?? "",/immutable/);
  const mobilePhoto = await get(`/urun-fotografi/${id}?foto=${item.photoIds[0]}&boyut=orta`);
  assert.equal(mobilePhoto.status, 200);
  assert.equal(mobilePhoto.headers.get("content-type"), "image/webp");
  assert.equal((await sharp(Buffer.from(await mobilePhoto.arrayBuffer())).metadata()).width, 820);
  const tilePhoto = await get(`/urun-fotografi/${id}?foto=${item.photoIds[0]}&boyut=mini`);
  assert.equal(tilePhoto.status, 200);
  assert.equal((await sharp(Buffer.from(await tilePhoto.arrayBuffer())).metadata()).width, 340);
  assert.equal((await get(`/urun-fotografi/gram-altin?foto=${item.photoIds[1]}`)).status,404);
  assert.equal((await get(`/urun-fotografi/${id}?foto=x`)).status,404);
  assert.equal((await get("/urun-fotografi/" + id)).status,200);

  const stale = await submit(update,"grams",formWith({...publishFields,name:"Eski kayıt"}));
  assert.match(stale.headers.get("location") ?? "",/notice=conflict/);
  assert.equal((await products()).find(p=>p.id===id)?.name,fields.name);

  const settings = await (await get("/panel?bolum=magaza", true)).text();
  const settingsSave = await submit(settings,"whatsapp",formWith({whatsapp:"+1 202 555 0119",address:"Test adresi",phone:"+90 212 000 00 00",email:"test@example.invalid",legalName:"Test Kuyumculuk",instagram:"@test.hesap",website:"https://example.invalid"}));
  assert.equal(settingsSave.status,303);
  assert.match(settingsSave.headers.get("location") ?? "",/settings-saved/);
  const detail = await (await get("/urun/" + id)).text();
  assert.match(detail,/https:\/\/wa\.me\/12025550119\?text=/);
  assert.ok(detail.includes(encodeURIComponent("https://example.invalid/urun/" + id)));
  const home = await (await get("/")).text();
  assert.match(home, /Test adresi/);
  assert.match(home, /Altının en/);
  assert.match(home, /antrasit\.webp/);
  assert.doesNotMatch(home + detail, /Demo fiyatı/);
  assert.match(home, /https:\/\/wa\.me\/12025550119/);
  assert.match(home, /Kategorileri keşfet/);
  assert.match(home, /Koleksiyonda ara/);
  assert.match(detail, /Bulunduğun yer/);
  assert.match(detail, /51\.923,20/);
  assert.match(detail.replace(/<[^>]+>/g, ""), /22 ayar · 7 g/);
  assert.match(home.replace(/<[^>]+>/g, ""), /22 ayar · 7 g/);
  assert.match(home.replace(/<[^>]+>/g, ""), /24 ayar · 1 g/);
  const tabs = [...home.matchAll(/<a[^>]*kategori=[^>]*>([^<]+)<\/a>/g)].map(item=>item[1]);
  for (const tab of ["Gram altın","Sarrafiye grubu","Bilezik","Bileklik","Kelepçe","Küpe","Kolye","Yüzük","Setler"]) assert.ok(tabs.includes(tab), tab);
  assert.doesNotMatch(home, />(?:Alyans|Set|Sarrafiye)</);
  assert.doesNotMatch(home + detail, /:E\{\\?"digest/);
  for (const tab of tabs) {
    const shown = (await products()).filter(p=>p.category===tab);
    assert.ok(shown.length >= 2, tab);
  }
  const order = ["Gram altın","Sarrafiye grubu","Bilezik","Bileklik","Kelepçe","Küpe","Kolye","Yüzük","Setler"];
  const positions = (await products()).map(p=>order.indexOf(p.category));
  assert.deepEqual(positions, [...positions].sort((a,b)=>a-b));
  assert.match(home, /Menüyü aç/);
  assert.doesNotMatch(home, /Tarihçemiz/);
  assert.match(home, /Bizi takip edin/);
  assert.match(home, /https:\/\/www\.instagram\.com\/test\.hesap\//);
  assert.match(home, /google\.com\/maps\/search\/\?api=1&amp;query=[^"]*Test%20adresi/);
  assert.match(home, />Ana Sayfa</);
  assert.equal(home.match(/aria-label="Koleksiyon kategorileri"[\s\S]*?<a[^>]*>([^<]+)<\/a>/)?.[1], "Tümü");
  assert.match(home, /Fiyatların son güncellenme saati/);
  assert.match(home, /tel:\+902120000000/);
  assert.match(detail, /id="aciklama"/);
  const kvkk = await (await get("/kvkk")).text();
  assert.match(kvkk, /Test Kuyumculuk/);
  assert.match(kvkk, /6698 sayılı/);
  assert.match(kvkk, /m\. 5\/2-c/);
  const plainSearch = await (await get("/?q=gecici+yuzugu")).text();
  assert.ok(plainSearch.includes(fields.name));
  assert.doesNotMatch(home, /Fiyat sorunuz/);
  const publicApi = await (await get("/api/products")).text();
  for (const page of [home, detail, publicApi]) assert.doesNotMatch(page, /ozan/i);
  assert.doesNotMatch(publicApi, /additionalMillesimal/);
  // One visitor gets 20 product-list calls a minute.
  const flood = await Promise.all(Array.from({ length: 21 }, () =>
    fetch(origin + "/api/products", { headers: { "x-forwarded-for": "10.9.9.9" } }).then((response) => response.status)));
  assert.equal(flood.filter((status) => status === 429).length, 1);
  assert.equal((await products()).find(p=>p.id==="gram-altin")?.priceKurus, 625159);
  assert.equal((await products()).find(p=>p.id==="ceyrek-altin")?.priceKurus, 1009467);

  // Gram altın ve sarrafiye kâr payı panelden değişir, işçilikli ürünler kâr payı almaz.
  const priceOf = async (productId: string) => (await products()).find(p=>p.id===productId)?.priceKurus;
  const ringBefore = await priceOf("ince-halka");
  const pricePanel = await (await get("/panel?bolum=fiyat", true)).text();
  assert.match(pricePanel, /Şu an %3/);
  assert.match((await submit(pricePanel, "margin", formWith({ margin: "25" }))).headers.get("location") ?? "", /margin-invalid/);
  assert.match((await submit(pricePanel, "margin", formWith({ margin: "2,5" }))).headers.get("location") ?? "", /margin-saved/);
  assert.equal(await priceOf("gram-altin"), Math.round(0.995 * 610000 * 1.025));
  assert.equal(await priceOf("ceyrek-altin"), Math.round(1.754 * 0.916 * 610000 * 1.025));
  assert.equal(await priceOf("ince-halka"), ringBefore);
  const marginPanel = await (await get("/panel?bolum=fiyat", true)).text();
  assert.match(marginPanel, /Şu an %2,5/);
  assert.match(marginPanel, /Kâr payı değişti/);
  await submit(marginPanel, "margin", formWith({ margin: "3" }));
  assert.equal(await priceOf("gram-altin"), 625159);
  assert.equal(await priceOf("ceyrek-altin"), 1009467);

  // Çok satanlar, kampanya, ana sayfa metni ve hazır yanıtlar panelden yönetilir.
  const panelPage = async (section: string) => (await get("/panel?bolum=" + section, true)).text();
  assert.doesNotMatch(home, /id="cok-satanlar"/);
  // A campaign aimed at best sellers falls back to the collection while that section is missing.
  const bestCampaign = formWith({ active: "on", target: "cok-satanlar", startsOn: "", endsOn: "", color: "#1d7a46", icon: "kalp" });
  bestCampaign.append("message", "Çok satan duyurusu");
  assert.match((await submit(await panelPage("kampanya"), "endsOn", bestCampaign)).headers.get("location") ?? "", /content-saved/);
  const noBestHome = await (await get("/")).text();
  assert.ok(noBestHome.includes("Çok satan duyurusu") && !noBestHome.includes('href="/#cok-satanlar"'), "campaign link has no hidden target");
  const addBest = async (productId: string, change: string) => submit(await panelPage("cok-satanlar"), "change", formWith({ id: productId, change }));
  assert.match((await addBest("dugum", "add")).headers.get("location") ?? "", /content-saved/);
  await addBest("isik", "add");
  await addBest("isik", "up");
  const ranked = (await products()).filter(p=>p.bestSellerRank !== null).sort((a,b)=>Number(a.bestSellerRank)-Number(b.bestSellerRank)).map(p=>p.id);
  assert.deepEqual(ranked, ["isik", "dugum"]);
  assert.ok((await (await get("/")).text()).includes('href="/#cok-satanlar"'), "campaign links to the visible best sellers");
  const campaignForm = await panelPage("kampanya");
  const campaign = formWith({ active: "on", target: "kategori:Setler", startsOn: "", endsOn: "", color: "#1d7a46", icon: "kalp" });
  campaign.append("message", "Test kampanyası"); campaign.append("message", ""); campaign.append("message", "İkinci duyuru");
  assert.match((await submit(campaignForm, "endsOn", campaign)).headers.get("location") ?? "", /content-saved/);
  const heroForm = formWith({ kicker: "", title: "Yeni <b>başlık</b>", emphasis: "", description: "", button: "Gör" });
  heroForm.set("image", new Blob([cover], { type: "image/png" }), "vitrin.png");
  const hero = await submit(await panelPage("vitrin"), "emphasis", heroForm);
  assert.match(hero.headers.get("location") ?? "", /content-saved/);
  const heroSource = encodeURIComponent(`/vitrin-gorseli/${(await getSiteContent()).hero.imageId}`);
  const heroImage = await get(`/_next/image?url=${heroSource}&w=32&q=75`);
  assert.equal(heroImage.status, 200);
  assert.equal((await sharp(Buffer.from(await heroImage.arrayBuffer())).metadata()).width, 32);
  const replies = formWith({ active: "on", greeting: "Test karşılama", fallback: "Test yönlendirme" });
  replies.append("question", "Test sorusu?"); replies.append("keywords", "test"); replies.append("answer", "{adres}");
  assert.match((await submit(await panelPage("whatsapp"), "greeting", replies)).headers.get("location") ?? "", /content-saved/);
  const managed = await (await get("/")).text();
  assert.match(managed, /id="cok-satanlar"/);
  assert.match(managed, /Test kampanyası/);
  assert.match(managed, /Yeni &lt;b&gt;başlık/);
  assert.match(managed, /Test karşılama/);
  assert.match(managed, /background:#1d7a46;color:#ffffff/);
  assert.doesNotMatch(managed, /Mağaza yönetimi/);
  // The storefront shows no management bar, not even to a signed-in jeweller.
  assert.doesNotMatch(await (await get("/", true)).text(), /Mağaza yönetimi/);
  assert.doesNotMatch(managed, /Kuyumcu paneli|href="\/panel"/);
  assert.match(await (await get("/kvkk")).text(), /Test kampanyası/);
  const expired = formWith({ active: "on", target: "", startsOn: "", endsOn: "2020-01-01", color: "#1d7a46", icon: "" });
  expired.append("message", "Test kampanyası");
  await submit(await panelPage("kampanya"), "endsOn", expired);
  assert.doesNotMatch(await (await get("/")).text(), /Test kampanyası/);
  const badCampaign = await submit(campaignForm, "endsOn", formWith({ active: "on", target: "https://example.invalid", startsOn: "", endsOn: "" }));
  assert.match(badCampaign.headers.get("location") ?? "", /campaign-invalid/);
  const badColor = formWith({ active: "on", target: "", startsOn: "", endsOn: "", color: "red;x", icon: "kalp" });
  badColor.append("message", "Test");
  assert.match((await submit(campaignForm, "endsOn", badColor)).headers.get("location") ?? "", /campaign-invalid/);
  const openCampaign = await submit(campaignForm, "endsOn", campaign, false);
  assert.equal(openCampaign.headers.get("location"), "/panel");
  assert.doesNotMatch(await (await get("/")).text(), /Test kampanyası/);

  // Sohbetten gelen ürün talepleri.
  const request = (body: unknown, from = origin) => fetch(origin + "/api/talep", {
    method: "POST", headers: { origin: from, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  assert.equal((await request({ name: "Ayşe", productId: "dugum" }, "https://example.invalid")).status, 403);
  assert.equal((await request({ name: "<b>x</b>", productId: "dugum" })).status, 400);
  assert.equal((await request({ name: "Ayşe", productId: "yok" })).status, 400);
  assert.equal((await request({ name: "a".repeat(600), productId: "dugum" })).status, 413);
  assert.equal((await request({ name: "Ayşe", productId: "dugum" })).status, 200);
  const requests = await panelPage("talepler");
  assert.match(requests, /Ayşe kişisine Düğüm bilgisi gönderildi\./);
  assert.match(requests, /Bildirim kurulmadı/);
  assert.doesNotMatch(await (await get("/panel?bolum=talepler")).text(), /Ayşe/);
  for (let i = 0; i < 4; i += 1) assert.equal((await request({ name: "Ayşe", productId: "dugum" })).status, 200);
  assert.equal((await request({ name: "Ayşe", productId: "dugum" })).status, 429);

  const categoryPage = await (await get("/?kategori=" + encodeURIComponent("Yüzük"))).text();
  assert.ok(categoryPage.includes(fields.name));
  assert.ok(!categoryPage.includes("Düğüm"));
  const searchPage = await (await get("/?q=" + encodeURIComponent("GEÇİCİ YÜZÜĞÜ"))).text();
  assert.ok(searchPage.includes(fields.name));
  assert.ok(!searchPage.includes("İnce halka"));
  const noMatch = await (await get("/?kategori=Bilezik&q=" + encodeURIComponent(fields.name))).text();
  assert.match(noMatch, /Aramana uygun ürün bulunamadı/);
  const invalid = await (await get("/?kategori=bilinmeyen")).text();
  assert.ok(invalid.includes(fields.name));
  // Searching for a category name lists the whole category.
  const categorySearch = await (await get("/?q=" + encodeURIComponent("yüzük"))).text();
  for (const name of ["İnce halka", "Şövalye", "Söz", fields.name]) assert.ok(categorySearch.includes(name), name);
  assert.ok(!categorySearch.includes("Düğüm"));
  assert.match(categorySearch, /aria-current="true"[^>]*>Yüzük</);

  const categoriesPage = await (await get("/panel?bolum=kategoriler", true)).text();
  assert.match(categoriesPage, /İçinde ürün olan kategori silinemez/);
  const createForm = categoriesPage.match(/<form\b[^>]*>(?:(?!<\/form>)[\s\S])*Kategori ekle[\s\S]*?<\/form>/)?.[0];
  assert.ok(createForm);
  assert.match((await submit(createForm, "name", formWith({ name: "  Halhal  " }))).headers.get("location") ?? "", /category-saved/);
  assert.match((await submit(createForm, "name", formWith({ name: "halhal" }))).headers.get("location") ?? "", /category-exists/);
  assert.match((await submit(createForm, "name", formWith({ name: "x".repeat(41) }))).headers.get("location") ?? "", /category-invalid/);
  assert.match(await (await get("/")).text(), />Halhal</);
  const newEditor = await (await get("/panel?urun=yeni", true)).text();
  assert.match(newEditor, /Yeni kategori ekle/);
  const inline = await submit(newEditor, "grams", formWith({ ...fields, name: "Kategori Testi", category: "__yeni__", newCategory: "Şahmeran", grams: "", purity: "", additional: "" }));
  assert.match(inline.headers.get("location") ?? "", /notice=saved/);
  const inlineId = new URL(inline.headers.get("location") ?? "", origin).searchParams.get("urun") ?? "";
  const categoryForm = async (name: string) => (await (await get("/panel?bolum=kategoriler", true)).text())
    .match(new RegExp(`<form\\b[^>]*>(?:(?!<\\/form>)[\\s\\S])*value="${name}"[\\s\\S]*?<\\/form>`))?.[0];
  assert.match(await (await get("/panel?bolum=kategoriler", true)).text(), /Şahmeran/);
  assert.equal(await categoryForm("Şahmeran"), undefined);
  const inlineDelete = (await (await get("/panel?urun=" + inlineId, true)).text()).match(/<form[^>]*>(?:(?!<\/form>)[\s\S])*Kalıcı olarak sil[\s\S]*?<\/form>/)?.[0];
  assert.ok(inlineDelete);
  await submit(inlineDelete, "id", formWith({ id: inlineId }));
  for (const name of ["Şahmeran", "Halhal"]) {
    const form = await categoryForm(name);
    assert.ok(form, name);
    assert.match((await submit(form, "name", formWith({ name }))).headers.get("location") ?? "", /category-deleted/);
  }
  assert.match((await submit(createForm, "name", formWith({ name: "Yüzük" }))).headers.get("location") ?? "", /category-exists/);
  const afterCategories = await (await get("/")).text();
  assert.doesNotMatch(afterCategories, />(?:Halhal|Şahmeran)</);

  const editorPath = "/panel?urun=" + id;
  const beforeQuote = await (await get(editorPath, true)).text();
  assert.doesNotMatch(beforeQuote, devClient);
  assert.match(beforeQuote, /Mağaza paneli/);
  assert.match(beforeQuote, /51\.923,20/);
  const actionBeforeQuote = formAction(beforeQuote);
  assert.ok(actionBeforeQuote);

  await applyCatalogQuote(620000, "2026-11-30T00:01:01.000Z");
  await recordQuoteFailure("2026-11-30T00:02:01.000Z");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const afterQuoteResponse = await get(editorPath, true);
    assert.equal(afterQuoteResponse.status, 200);
    assert.equal(afterQuoteResponse.headers.get("set-cookie"), null);
    const afterQuote = await afterQuoteResponse.text();
    assert.match(afterQuote, /Mağaza paneli/);
    assert.doesNotMatch(afterQuote, /ozan/i);
    assert.match(afterQuote, /52\.774,40/);
    assert.match(afterQuote, /Son kur okuması başarısız/);
    assert.doesNotMatch(afterQuote, devClient);
    assert.equal(formAction(afterQuote), actionBeforeQuote);
  }
  const currentPrice = async () => (await products()).find(p=>p.id===id)?.priceKurus;
  // Within 3 millesimal of the target and before ten minutes: keep.
  await applyCatalogQuote(621000, "2026-11-30T00:05:01.000Z");
  assert.equal(await currentPrice(), 5277440);
  // Ten minutes after the last refresh: back to the target, even at an unchanged rate.
  await applyCatalogQuote(621000, "2026-11-30T00:10:01.000Z");
  assert.equal(await currentPrice(), Math.round(7 * 1.216 * 621000));
  // A large move before the next refresh still crosses the threshold.
  await applyCatalogQuote(635000, "2026-11-30T00:12:01.000Z");
  assert.equal(await currentPrice(), Math.round(7 * 1.216 * 635000));
  // A falling rate also returns to the target at the next refresh.
  await applyCatalogQuote(634000, "2026-11-30T00:20:01.000Z");
  assert.equal(await currentPrice(), Math.round(7 * 1.216 * 634000));
  // Online sale in test mode: buy button, test checkout, sold out, delete guard.
  const revisionOf = (html: string) => Number(html.match(/name="revision" value="(\d+)"/)?.[1]);
  const deleteFormOf = (html: string) => html.match(/<form[^>]*>(?:(?!<\/form>)[\s\S])*Kalıcı olarak sil[\s\S]*?<\/form>/)?.[0];
  let saleEditor = await (await get(editorPath, true)).text();
  const saleFields = {...fields,id,published:"on",onlineSale:"on"};
  // Profit type: the percentage replaces the millesimal, and switching back restores it.
  assert.ok(saleEditor.includes('name="profitMode" value="percent"'));
  const toPercent = await submit(saleEditor, "grams", formWith({...fields,id,published:"on",revision:revisionOf(saleEditor),profitMode:"percent"}));
  assert.match(toPercent.headers.get("location") ?? "", /notice=saved/);
  assert.equal(await currentPrice(), Math.round(7 * 0.916 * 634000 * 1.03));
  saleEditor = await (await get(editorPath, true)).text();
  assert.ok(!saleEditor.includes('name="additional"'), "the percentage hides the millesimal field");
  assert.match(saleEditor, /name="productMargin"[^>]*value="3"/, "the rate starts at the shop-wide 3%");
  // The product's own rate, then back to the shop-wide rate; an invalid rate is refused.
  const ownRate = await submit(saleEditor, "grams", formWith({...fields,id,published:"on",revision:revisionOf(saleEditor),profitMode:"percent",productMargin:"4,5"}));
  assert.match(ownRate.headers.get("location") ?? "", /notice=saved/);
  assert.equal(await currentPrice(), Math.round(7 * 0.916 * 634000 * 1.045));
  saleEditor = await (await get(editorPath, true)).text();
  assert.match(saleEditor, /name="productMargin"[^>]*value="4,5"/);
  const badRate = await submit(saleEditor, "grams", formWith({...fields,id,published:"on",revision:revisionOf(saleEditor),profitMode:"percent",productMargin:"25"}));
  assert.match(badRate.headers.get("location") ?? "", /notice=margin-invalid/);
  const shopRate = await submit(saleEditor, "grams", formWith({...fields,id,published:"on",revision:revisionOf(saleEditor),profitMode:"percent",productMargin:"3"}));
  assert.match(shopRate.headers.get("location") ?? "", /notice=saved/);
  assert.equal(await currentPrice(), Math.round(7 * 0.916 * 634000 * 1.03));
  saleEditor = await (await get(editorPath, true)).text();
  const toMillesimal = await submit(saleEditor, "grams", formWith({...fields,id,published:"on",revision:revisionOf(saleEditor),profitMode:"millesimal",features:"Uzunluk: 2,3 cm\n\nÜrün çift olarak satılmaktadır"}));
  assert.match(toMillesimal.headers.get("location") ?? "", /notice=saved/);
  // Product details: automatic gold details, the typed lines, and the confirmed service badges.
  const detailsPage = (await (await get("/urun/" + id)).text()).replace(/<!-- -->/g, "");
  assert.ok(detailsPage.includes("Ürün özellikleri") && detailsPage.includes("<strong>Uzunluk:</strong> 2,3 cm") && detailsPage.includes("Ürün çift olarak satılmaktadır"));
  assert.ok(detailsPage.includes("<strong>Altın ayarı:</strong> 22 ayar (916 milyem)") && detailsPage.includes("<strong>Ağırlık:</strong> 7 gram"));
  assert.ok(["Ücretsiz kargo", "Sigortalı kargo", "Damgalı ve sertifikalı", "14 gün iade"].every((badge) => detailsPage.includes(badge)));
  assert.equal(await currentPrice(), Math.round(7 * 1.216 * 634000));
  saleEditor = await (await get(editorPath, true)).text();
  const badStock = await submit(saleEditor, "grams", formWith({...saleFields,revision:revisionOf(saleEditor),stock:"abc"}));
  assert.match(badStock.headers.get("location") ?? "", /notice=sale-invalid/);
  const saleOn = await submit(saleEditor, "grams", formWith({...saleFields,revision:revisionOf(saleEditor),stock:"2"}));
  assert.match(saleOn.headers.get("location") ?? "", /notice=saved/);
  let productHtml = await (await get("/urun/" + id)).text();
  assert.ok(productHtml.includes(`/satin-al/${id}`) && productHtml.includes(">Satın al<"));
  assert.ok(productHtml.includes("parça"));
  const cards = await (await get("/?kategori=" + encodeURIComponent(fields.category))).text();
  assert.ok(cards.includes(`/satin-al/${id}`), "product cards offer buying");
  // Withdrawal exception: set per product in the panel, shown before payment.
  const exemptNote = "cayma hakkı kapsamı dışındadır";
  assert.ok(!productHtml.includes(exemptNote));
  saleEditor = await (await get(editorPath, true)).text();
  const exemptOn = await submit(saleEditor, "grams", formWith({...saleFields,revision:revisionOf(saleEditor),stock:"2",withdrawalExempt:"on"}));
  assert.match(exemptOn.headers.get("location") ?? "", /notice=saved/);
  const exemptPage = await (await get("/urun/" + id)).text();
  assert.ok(exemptPage.includes(exemptNote), "product page shows the exception");
  assert.ok(!exemptPage.includes("14 gün iade") && exemptPage.includes("Uzunluk:"), "no return badge; details kept when the form leaves them out");
  assert.ok((await (await fetch(origin + "/satin-al/" + id)).text()).includes(exemptNote), "buy step shows the exception");
  assert.ok((await (await get("/panel?bolum=urunler", true)).text()).includes("Cayma istisnası"), "panel list marks it");
  const buy = await fetch(origin + "/satin-al/" + id, { redirect: "manual" });
  assert.equal(buy.status, 200);
  const buyHtml = await buy.text();
  assert.ok(buyHtml.includes("Deneme modu") && buyHtml.includes("ödeme alınmaz"));
  assert.match(buyHtml, /noindex/);
  const salePanel = await (await get("/panel?bolum=satis", true)).text();
  assert.ok(salePanel.includes(fields.name) && salePanel.includes("Satışa hazır") && salePanel.includes("Deneme modu"));
  saleEditor = await (await get(editorPath, true)).text();
  const listedDelete = deleteFormOf(saleEditor);
  assert.ok(listedDelete);
  assert.match((await submit(listedDelete, "id", formWith({ id }))).headers.get("location") ?? "", /notice=delete-listed/);
  const soldOut = await submit(saleEditor, "grams", formWith({...saleFields,revision:revisionOf(saleEditor),stock:"0"}));
  assert.match(soldOut.headers.get("location") ?? "", /notice=saved/);
  productHtml = await (await get("/urun/" + id)).text();
  assert.ok(productHtml.includes("Stokta yok") && productHtml.includes("En kısa zamanda yenisi gelecektir") && !productHtml.includes(`/satin-al/${id}`));
  assert.ok(!productHtml.includes("cayma hakkı kapsamı dışındadır"), "unticking removes the exception");
  // Sold out: stays in the collection as "Stokta yok", without a buy button; gone from the chat list...
  const soldOutCards = await (await get("/?kategori=" + encodeURIComponent(fields.category))).text();
  assert.ok(soldOutCards.includes(`/urun/${id}`) && !soldOutCards.includes(`/satin-al/${id}`));
  assert.ok(soldOutCards.includes("Stokta yok") && soldOutCards.includes("En kısa zamanda yenisi gelecektir"));
  assert.equal((await products()).some((product) => product.id === id), false);
  // ...and as a best seller too.
  saleEditor = await (await get(editorPath, true)).text();
  const soldOutBest = await submit(saleEditor, "grams", formWith({...saleFields,revision:revisionOf(saleEditor),stock:"0",bestSeller:"on"}));
  assert.match(soldOutBest.headers.get("location") ?? "", /notice=saved/);
  const soldOutHome = await (await get("/")).text();
  assert.ok(soldOutHome.includes(`/urun/${id}`) && !soldOutHome.includes(`/satin-al/${id}`));
  assert.ok(soldOutHome.includes("En kısa zamanda yenisi gelecektir"));
  const soldOutBuy = await fetch(origin + "/satin-al/" + id, { redirect: "manual" });
  assert.equal(soldOutBuy.status, 307);
  assert.match(soldOutBuy.headers.get("location") ?? "", new RegExp(`/urun/${id}$`));
  assert.equal((await fetch(origin + "/satin-al/yok-boyle-urun", { redirect: "manual" })).status, 404);
  // Stock from the product list: + and −, typed count, invalid count, filters kept, sold-out filter.
  const back = "bolum=urunler&durum=satista&sirala=stok-az";
  const stockList = await (await get("/panel?" + back, true)).text();
  assert.ok(stockList.includes(`id="stok-${id}"`) && stockList.includes("Tükendi, vitrinde “Stokta yok”"));
  assert.ok(stockList.includes("Kâr: ") && stockList.includes(" milyem") && stockList.includes("hedef "), "list shows the live markup");
  const stockForm = (marker: string) => [...stockList.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map((item) => item[0])
    .find((item) => item.includes(`name="id" value="${id}"`) && item.includes(marker));
  const plusForm = stockForm('value="+1"');
  const setForm = stockForm('name="stock"');
  assert.ok(plusForm && setForm);
  assert.equal((await submit(plusForm, "change", formWith({ id, change: "+1", back }), false)).status, 303);
  assert.equal((await (await get(editorPath, true)).text()).match(/name="stock"[^>]*value="(\d+)"/)?.[1], "0", "signed-out stock change is ignored");
  const plus = await submit(plusForm, "change", formWith({ id, change: "+1", back }));
  assert.match(plus.headers.get("location") ?? "", new RegExp(`durum=satista.*sirala=stok-az.*notice=stock-saved$`));
  assert.ok((await (await get("/urun/" + id)).text()).includes(`/satin-al/${id}`), "restocked product is buyable again");
  assert.match((await submit(setForm, "stock", formWith({ id, stock: "abc", back }))).headers.get("location") ?? "", /notice=stock-invalid/);
  assert.match((await submit(setForm, "stock", formWith({ id, stock: "1000", back }))).headers.get("location") ?? "", /notice=stock-invalid/);
  assert.match((await submit(setForm, "stock", formWith({ id, stock: "4", back }))).headers.get("location") ?? "", /notice=stock-saved/);
  assert.match((await submit(stockForm('value="-1"') ?? "", "change", formWith({ id, change: "-1", back }))).headers.get("location") ?? "", /notice=stock-saved/);
  const afterStock = await (await get("/panel?bolum=urunler&durum=satista", true)).text();
  assert.ok(afterStock.includes("Son 3 parça"), "low stock is flagged");
  assert.match(await (await get(editorPath, true)).text(), /name="stock"[^>]*value="3"/);
  assert.ok(!(await (await get("/panel?bolum=urunler&durum=tukenen", true)).text()).includes(`id="stok-${id}"`));
  assert.ok((await (await get("/panel", true)).text()).includes("Çevrimiçi satış ve stok"));

  const afterPublish = await (await get(editorPath, true)).text();
  const archive = await submit(afterPublish, "grams", formWith({...fields,id,revision:revisionOf(afterPublish)}));
  assert.match(archive.headers.get("location") ?? "",/notice=saved/);
  assert.equal((await get("/urun/" + id)).status,404);
  assert.equal((await get("/urun-fotografi/" + id)).status,404);
  assert.equal((await products()).length,22);

  const deleteForm = (await (await get(editorPath, true)).text()).match(/<form[^>]*>(?:(?!<\/form>)[\s\S])*Kalıcı olarak sil[\s\S]*?<\/form>/)?.[0];
  assert.ok(deleteForm);
  assert.match((await submit(deleteForm, "id", formWith({ id }))).headers.get("location") ?? "", /notice=deleted/);
  assert.match(await (await get(editorPath, true)).text(), /Ürün bulunamadı/);

  const logoutForm = settings.match(/<form[^>]*>[\s\S]*?<\/form>/g)?.find(item=>item.includes("Çıkış yap"));
  assert.ok(logoutForm);
  const logoutId = formAction(logoutForm);
  assert.ok(logoutId);
  const logoutBody = new FormData();
  logoutBody.set(logoutId, "");
  const logout = await fetch(origin+"/panel",{method:"POST",headers:{origin,cookie},body:logoutBody,redirect:"manual"});
  assert.equal(logout.status,303);
  assert.match(await (await get("/panel", true)).text(),/Kuyumcu girişi/);
  console.log("Çoklu fotoğraf, çok satanlar, kampanya, ana sayfa metni, hazır yanıtlar ve yönetim çubuğunun vitrinde çıkmadığı doğrulandı.");
  console.log("Panel giriş/çıkış, yetki, fotoğraf, taslak, yayın, form çakışması, kur yazımı sırasında panel kararlılığı ve WhatsApp doğrulandı.");
  console.log("Çevrimiçi satış: Satın al düğmesi, deneme ödeme sayfası, tükendi durumu ve silme koruması doğrulandı.");
} finally {
  server.kill("SIGTERM");
  await serverClosed;
  rmSync(testDirectory, { recursive: true });
}
