import type { NextRequest } from "next/server";
import { finishRequest, getCatalogProduct, getShopSettings, saveRequest } from "@/lib/catalog-store";
import { anonymousName, readName } from "@/lib/chat-engine";
import { notifyShop } from "@/lib/whatsapp-notify";
import { rateLimiter, visitorIp } from "@/lib/rate-limit";

// Each request can message the store, so a flood is cut off here.
const allowed = rateLimiter({ windowMs: 10 * 60 * 1000, perVisitor: 5, overall: 40 });

// Stops reading once the body passes the limit, so a huge upload never sits in memory.
async function readLimited(request: NextRequest, maxBytes: number) {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    return new Response(null, { status: 403 });
  }
  const raw = await readLimited(request, 2000);
  if (raw === null || raw.length > 500) return new Response(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof body !== "object" || body === null || !("name" in body) || !("productId" in body) ||
      typeof body.name !== "string" || typeof body.productId !== "string") {
    return new Response(null, { status: 400 });
  }
  const name = body.name === anonymousName ? anonymousName : readName(body.name);
  const product = await getCatalogProduct(body.productId);
  if (!name || !product) return new Response(null, { status: 400 });
  if (!allowed(await visitorIp())) {
    return new Response(null, { status: 429 });
  }
  const id = await saveRequest(name, product.id, product.name);
  await finishRequest(id, await notifyShop((await getShopSettings()).whatsapp, name, product.name));
  return Response.json({ ok: true });
}
