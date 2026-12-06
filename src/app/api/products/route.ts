import { connection } from "next/server";
import { keepPricesFresh } from "@/lib/quote-refresh";
import { listCatalogProducts } from "@/lib/catalog-store";
import { isSoldOut } from "@/lib/purchase";
import { rateLimiter, visitorIp } from "@/lib/rate-limit";

// Every call reads the database and may refresh the quote, so one visitor gets 20 a minute.
const allowed = rateLimiter({ windowMs: 60 * 1000, perVisitor: 20 });

export async function GET() {
  await connection();
  if (!allowed(await visitorIp())) return Response.json({ status: "too-many-requests" }, { status: 429, headers: { "Retry-After": "60" } });
  await keepPricesFresh();
  return Response.json(
    // The chat assistant reads this list; it should not offer what cannot be bought.
    { mode: "demo", products: (await listCatalogProducts()).filter((product) => !isSoldOut(product)) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
