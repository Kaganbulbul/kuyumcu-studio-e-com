// Storefront UX checks in a real Chrome: layout at four widths, the buy action on every card,
// touch targets, contrast, keyboard focus, accessible names, and the buy flow end to end.
// Needs a production build (npm run build) and Chrome (CHROME_PATH, default: macOS location).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const testDirectory = mkdtempSync(join(tmpdir(), "kuyumcu-ux-"));
process.env.KUYUMCU_DB_PATH = join(testDirectory, "catalog.sqlite");
delete process.env.TURSO_DATABASE_URL;

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  assert.ok(address && typeof address !== "string");
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return address.port;
}

// A catalog where everything is on sale, one best seller is sold out and one product is sold out.
const store = await import("../src/lib/catalog-store.ts");
const { syncIkas } = await import("../src/lib/ikas-sync.ts");
await store.applyCatalogQuote(629160, new Date().toISOString());
await store.saveShopSettings({ whatsapp: "905550000000", address: "", website: "", phone: "", email: "", legalName: "", instagram: "" });
const soldOutBest = "soz-alyans";
const soldOutPlain = "plaka-kolye";
for (const product of await store.listAdminProducts()) {
  const { weightMilligrams, purityMillesimal, additionalMillesimal } = product;
  assert.ok(weightMilligrams !== null && purityMillesimal !== null && additionalMillesimal !== null, product.id);
  await store.saveCatalogProduct(product.id, product.revision, {
    name: product.name, category: product.category, material: product.material, description: product.description,
    published: true, pricing: { weightMilligrams, purityMillesimal, additionalMillesimal },
    sale: { online: true, stock: product.id === soldOutBest || product.id === soldOutPlain ? 0 : 1, withdrawalExempt: false },
  });
}
await store.changeBestSeller(soldOutBest, "add");
await store.changeBestSeller("burma-bilezik", "add");
await syncIkas("UX testi");
const listed = await store.listCatalogProducts();
const onSale = listed.filter((product) => product.stock > 0);

const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], {
  cwd, env: { ...process.env, KUYUMCU_VISIT_QUOTES: "off", SITE_PASSWORD: "", WHATSAPP_TOKEN: "" }, stdio: ["ignore", "ignore", "inherit"],
});
const debugPort = await freePort();
const chrome = spawn(process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", `--remote-debugging-port=${debugPort}`, `--user-data-dir=${join(testDirectory, "chrome")}`, "--no-first-run", "about:blank",
], { stdio: "ignore" });

type Result = { check: string; ok: boolean; detail: string };
const results: Result[] = [];
const record = (check: string, ok: boolean, detail = "") => { results.push({ check, ok, detail }); };

try {
  for (let i = 0; i < 50; i++) {
    if (await fetch(origin + "/api/health").then((r) => r.ok).catch(() => false)) break;
    await wait(200);
  }
  let socketUrl = "";
  for (let i = 0; i < 50 && !socketUrl; i++) {
    await wait(200);
    try {
      const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json() as { type: string; webSocketDebuggerUrl: string }[];
      socketUrl = targets.find((target) => target.type === "page")?.webSocketDebuggerUrl ?? "";
    } catch { /* Chrome is starting */ }
  }
  assert.ok(socketUrl, "Chrome başlatılamadı");
  const socket = new WebSocket(socketUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  let nextId = 0;
  const pending = new Map<number, (value: { result?: Record<string, unknown> }) => void>();
  socket.onmessage = (message) => {
    const data = JSON.parse(String(message.data));
    pending.get(data.id)?.(data);
    pending.delete(data.id);
  };
  const send = (method: string, params: Record<string, unknown> = {}) => new Promise<{ result?: Record<string, unknown> }>((resolve) => {
    pending.set(++nextId, resolve);
    socket.send(JSON.stringify({ id: nextId, method, params }));
  });
  const evaluate = async <T,>(expression: string): Promise<T> => {
    const reply = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    const value = (reply.result as { result?: { value?: T } } | undefined)?.result?.value;
    return value as T;
  };
  const open = async (path: string, width: number, height = 900) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await send("Page.navigate", { url: origin + path });
    for (let i = 0; i < 40; i++) {
      await wait(150);
      if (await evaluate<boolean>("document.readyState === 'complete'")) break;
    }
    await wait(400);
  };
  await send("Page.enable");
  await send("Runtime.enable");

  // Helpers run inside the page.
  const pageHelpers = `
    const rgb = (value) => (value.match(/[\\d.]+/g) || []).map(Number);
    const luminance = ([r, g, b]) => [r, g, b].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const background = (element) => {
      for (let node = element; node; node = node.parentElement) {
        const color = rgb(getComputedStyle(node).backgroundColor);
        if (color.length >= 3 && (color[3] ?? 1) > 0.5) return color;
      }
      return [255, 255, 255];
    };
    const contrast = (element) => {
      const a = luminance(rgb(getComputedStyle(element).color)), b = luminance(background(element));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
  `;

  for (const width of [320, 390, 768, 1280]) {
    await open("/#koleksiyon", width);
    const layout = await evaluate<{
      overflow: number; cards: number; buys: number; withoutBuy: string[]; soldOut: { buy: boolean; note: boolean }[];
      misaligned: number; smallTargets: string[]; lowContrast: string[]; unnamed: number; duplicateNames: number; labelMismatch: string[];
    }>(`(() => {
      ${pageHelpers}
      const collection = document.querySelector("#koleksiyon");
      const cards = [...collection.querySelectorAll("article")];
      const buys = cards.map((card) => [...card.querySelectorAll('a[href^="/satin-al/"]')]);
      const rows = new Map();
      cards.forEach((card, index) => {
        const top = Math.round(card.getBoundingClientRect().top);
        const buy = buys[index][0];
        if (!buy) return;
        rows.set(top, [...(rows.get(top) || []), Math.round(buy.getBoundingClientRect().top)]);
      });
      const misaligned = [...rows.values()].filter((tops) => Math.max(...tops) - Math.min(...tops) > 1).length;
      const targets = [...collection.querySelectorAll("article a, article button")].filter((element) => element.offsetParent);
      const actionTargets = targets.filter((element) => !element.closest("h3") && !element.querySelector("img, picture, span[class*=frame]"));
      const smallTargets = actionTargets.filter((element) => {
        const box = element.getBoundingClientRect();
        return box.height < 44 || box.width < 44;
      }).map((element) => element.textContent.trim() + " " + Math.round(element.getBoundingClientRect().height) + "px");
      const texts = [...collection.querySelectorAll("article a, article p, article h3")].filter((element) => element.offsetParent && element.textContent.trim());
      const lowContrast = texts.filter((element) => contrast(element) < 4.5).map((element) => element.textContent.trim().slice(0, 30) + " " + contrast(element).toFixed(2));
      const named = targets.map((element) => (element.getAttribute("aria-label") || element.textContent).trim());
      const buyNames = buys.flat().map((element) => element.getAttribute("aria-label") || element.textContent.trim());
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        cards: cards.length,
        buys: buys.flat().length,
        withoutBuy: cards.filter((card, index) => buys[index].length !== 1 && !card.textContent.includes("Stokta yok")).map((card) => card.querySelector("h3")?.textContent ?? "?"),
        soldOut: ["${soldOutBest}", "${soldOutPlain}"].map((id) => collection.querySelector('a[href="/urun/' + id + '"]')?.closest("article"))
          .map((card) => ({ buy: !card || !!card.querySelector('a[href^="/satin-al/"]'), note: !!card?.textContent.includes("Stokta yok") })),
        misaligned, smallTargets, lowContrast,
        unnamed: named.filter((name) => !name).length,
        duplicateNames: buyNames.length - new Set(buyNames).size,
        // WCAG 2.5.3: a spoken name starts with the visible text, so voice control finds it.
        labelMismatch: targets.filter((element) => {
          const label = element.getAttribute("aria-label"); const text = element.textContent.trim();
          return label && text && !element.querySelector("img, picture") && !label.toLocaleLowerCase("tr").includes(text.toLocaleLowerCase("tr"));
        }).map((element) => element.textContent.trim()),
      };
    })()`);
    record(`${width}px · yatay taşma yok`, layout.overflow <= 0, `${layout.overflow}px`);
    record(`${width}px · tükenenler dahil her ürün listede`, layout.cards === listed.length, `${layout.cards}/${listed.length} kart`);
    record(`${width}px · stoktaki her kartta tek “Satın al”`, layout.withoutBuy.length === 0 && layout.buys === onSale.length, layout.withoutBuy.join(", ") || `${layout.buys} düğme`);
    record(`${width}px · tükenen ürün “Stokta yok”, “Satın al” yok`, layout.soldOut.every((card) => card.note && !card.buy));
    record(`${width}px · aynı satırdaki düğmeler hizalı`, layout.misaligned === 0, `${layout.misaligned} kayık satır`);
    record(`${width}px · dokunma alanı ≥ 44px`, layout.smallTargets.length === 0, layout.smallTargets.slice(0, 3).join("; "));
    record(`${width}px · metin kontrastı ≥ 4.5:1`, layout.lowContrast.length === 0, layout.lowContrast.slice(0, 3).join("; "));
    record(`${width}px · görünen metin erişilebilir adda (WCAG 2.5.3)`, layout.labelMismatch.length === 0, layout.labelMismatch.slice(0, 3).join(", "));
    record(`${width}px · erişilebilir adlar dolu ve tekil`, layout.unnamed === 0 && layout.duplicateNames === 0, `${layout.unnamed} adsız, ${layout.duplicateNames} tekrar`);
  }

  // Buy button contrast and its hierarchy over the WhatsApp link.
  await open("/#koleksiyon", 1280);
  const hierarchy = await evaluate<{ buyContrast: number; buyHeight: number; askWeight: number; buyWeight: number; buyFilled: boolean; askFilled: boolean }>(`(() => {
    ${pageHelpers}
    const card = document.querySelector("#koleksiyon article");
    const buy = card.querySelector('a[href^="/satin-al/"]');
    const ask = card.querySelector('a[href^="https://wa.me"]');
    const filled = (element) => { const c = rgb(getComputedStyle(element).backgroundColor); return c.length >= 3 && (c[3] ?? 1) > 0.5; };
    return { buyContrast: contrast(buy), buyHeight: buy.getBoundingClientRect().height,
      buyWeight: Number(getComputedStyle(buy).fontWeight), askWeight: Number(getComputedStyle(ask).fontWeight),
      buyFilled: filled(buy), askFilled: filled(ask) };
  })()`);
  record("“Satın al” yazı/zemin kontrastı ≥ 4.5:1", hierarchy.buyContrast >= 4.5, hierarchy.buyContrast.toFixed(2));
  record("Ana eylem tek: “Satın al” dolgulu, WhatsApp ikincil", hierarchy.buyFilled && !hierarchy.askFilled && hierarchy.buyWeight >= hierarchy.askWeight,
    `dolgu ${hierarchy.buyFilled}/${hierarchy.askFilled}, kalınlık ${hierarchy.buyWeight}/${hierarchy.askWeight}`);

  // Keyboard: Tab reaches a buy button and the focus ring is visible.
  await open("/#koleksiyon", 1280);
  let focus = { buy: false, outline: 0 };
  for (let i = 0; i < 120 && !focus.buy; i++) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    focus = await evaluate<{ buy: boolean; outline: number }>(`(() => {
      const element = document.activeElement;
      const style = getComputedStyle(element);
      return { buy: !!element?.matches('#koleksiyon a[href^="/satin-al/"]'), outline: style.outlineStyle === "none" ? 0 : parseFloat(style.outlineWidth) };
    })()`);
  }
  record("Klavye: Tab ile “Satın al”a ulaşılıyor", focus.buy);
  record("Klavye: odak halkası görünür (≥ 2px)", focus.outline >= 2, `${focus.outline}px`);

  // Buy flow: the card's product and price open on the buy page.
  for (const width of [390, 1280]) {
    await open("/#koleksiyon", width);
    const card = await evaluate<{ name: string; price: string; href: string; x: number; y: number }>(`(() => {
      const card = document.querySelector("#koleksiyon article");
      const buy = card.querySelector('a[href^="/satin-al/"]');
      buy.scrollIntoView({ block: "center" });
      const box = buy.getBoundingClientRect();
      return { name: card.querySelector("h3").textContent.trim(), price: card.querySelector("[class*=productPrice]").textContent.trim(),
        href: buy.getAttribute("href"), x: box.left + box.width / 2, y: box.top + box.height / 2 };
    })()`);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: card.x, y: card.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: card.x, y: card.y, button: "left", clickCount: 1 });
    let landed = { path: "", heading: "", text: "" };
    for (let i = 0; i < 40 && landed.path !== card.href; i++) {
      await wait(200);
      landed = await evaluate<typeof landed>(`({ path: location.pathname, heading: document.querySelector("h1")?.textContent.trim() ?? "", text: document.body.innerText })`);
    }
    record(`${width}px · “Satın al” doğru ürüne gidiyor`, landed.path === card.href && landed.heading === card.name, `${card.name} → ${landed.path}`);
    record(`${width}px · ödeme adımında kart fiyatı aynı`, landed.text.includes(card.price), card.price);
    record(`${width}px · deneme modu açıkça yazıyor`, landed.text.includes("Deneme modu") && landed.text.includes("ödeme alınmaz"));
  }

  // Sold out: a best seller stays in its section with the restock note and no buy button.
  await open("/", 1280);
  const bestSeller = await evaluate<{ found: boolean; buy: boolean; note: boolean }>(`(() => {
    const link = [...document.querySelectorAll('a[href="/urun/${soldOutBest}"]')].find((element) => !element.closest("#koleksiyon"));
    const card = link?.closest("article");
    return { found: !!card, buy: !!card?.querySelector('a[href^="/satin-al/"]'), note: !!card?.textContent.includes("En kısa zamanda yenisi gelecektir") };
  })()`);
  record("Tükenen çok satan: bölümde görünüyor", bestSeller.found);
  record("Tükenen çok satan: “Satın al” yok, bilgi notu var", !bestSeller.buy && bestSeller.note);

  // Product page: buy first, WhatsApp second, both big enough to tap on a phone.
  await open(`/urun/${onSale[0].id}`, 390);
  const detail = await evaluate<{ order: string[]; heights: number[] }>(`(() => {
    const actions = [...document.querySelectorAll("#aciklama a")].filter((element) => /Satın al|WhatsApp/.test(element.textContent));
    return { order: actions.map((element) => element.textContent.trim()), heights: actions.map((element) => Math.round(element.getBoundingClientRect().height)) };
  })()`);
  record("Ürün sayfası: önce “Satın al”, sonra WhatsApp", detail.order[0] === "Satın al" && detail.order[1]?.includes("WhatsApp"), detail.order.join(" → "));
  record("Ürün sayfası: düğmeler ≥ 44px", detail.heights.every((height) => height >= 44), detail.heights.join(", "));

  // Logo: a full reload of the home page, from another page and from the home page itself.
  for (const path of [`/urun/${onSale[0].id}`, "/"]) {
    await open(path, 1280);
    await evaluate(`(() => { window.__sameDocument = true; document.querySelector('header a[href="/"]').click(); return 1; })()`);
    let reloaded = false;
    for (let i = 0; i < 40 && !reloaded; i++) {
      await wait(150);
      reloaded = await evaluate<boolean>(`document.readyState === "complete" && window.__sameDocument === undefined && location.pathname === "/"`).catch(() => false);
    }
    record(`Logo: ${path === "/" ? "ana sayfada" : "ürün sayfasında"} tıklayınca sayfa yenileniyor`, reloaded);
  }

  socket.close();
} finally {
  const chromeClosed = once(chrome, "close");
  chrome.kill();
  server.kill("SIGTERM");
  await Promise.all([chromeClosed, once(server, "close")]).catch(() => undefined);
  rmSync(testDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

const width = Math.max(...results.map((result) => result.check.length));
for (const result of results) console.log(`${result.ok ? "✓" : "✗"} ${result.check.padEnd(width)}  ${result.detail}`);
const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} UX kontrolü geçti.`);
if (failed.length) process.exit(1);
