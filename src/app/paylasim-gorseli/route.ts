import type { NextRequest } from "next/server";
import sharp from "sharp";
import { getProductPhoto, getSiteContent, getSiteImage } from "@/lib/catalog-store";

// Link previews (WhatsApp, Instagram, Facebook, X) read JPEG reliably, at 1200×630.
// ?urun=<id> uses the product's first photo; without it, the home page photo.
async function sourceImage(request: NextRequest) {
  const productId = request.nextUrl.searchParams.get("urun");
  if (productId) {
    const photo = await getProductPhoto(productId, { photoId: null, small: false, includeDraft: false });
    if (photo) return photo.bytes;
  }
  const { imageId } = (await getSiteContent()).hero;
  const hero = imageId === null ? undefined : await getSiteImage(imageId);
  if (hero) return hero.bytes;
  const fallback = await fetch(new URL("/tasarim/antrasit.webp", request.url));
  return fallback.ok ? new Uint8Array(await fallback.arrayBuffer()) : null;
}

export async function GET(request: NextRequest) {
  const bytes = await sourceImage(request);
  if (!bytes) return new Response(null, { status: 404 });
  try {
    const jpeg = await sharp(bytes, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(1200, 630, { fit: "cover" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(jpeg), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
