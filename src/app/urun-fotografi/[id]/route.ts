import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import sharp from "sharp";
import { getProductPhoto } from "@/lib/catalog-store";
import { isPanelSignedIn } from "@/lib/panel-auth";
import { hasSiteAccess, siteCookie } from "@/lib/site-gate";

type Photo = { bytes: Uint8Array; type: string };
// final: false for busy or failed resizes, which must not be cached as the variant.
type Variant = { photo: Photo; final: boolean };
const photoVariants = new Map<string, Promise<Variant>>();
// Bounds Sharp work even when cache entries are evicted while still running.
const maxResizing = 2;
let resizing = 0;

async function resizePhoto(photo: Photo, width: number): Promise<Variant> {
  resizing += 1;
  try {
    const bytes = await sharp(photo.bytes, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(width, width, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 77 })
      .toBuffer();
    return { photo: bytes.length < photo.bytes.length ? { bytes, type: "image/webp" } : photo, final: true };
  } finally {
    resizing -= 1;
  }
}

function photoVariant(photo: Photo, width: number): Promise<Variant> {
  const key = `${width}:${createHash("sha256").update(photo.bytes).digest("hex")}`;
  const cached = photoVariants.get(key);
  if (cached) return cached;
  // Busy: serve the stored photo instead of queueing more work.
  if (resizing >= maxResizing) return Promise.resolve({ photo, final: false });

  const variant = resizePhoto(photo, width).catch(() => {
    if (photoVariants.get(key) === variant) photoVariants.delete(key);
    return { photo, final: false };
  });
  if (photoVariants.size >= 32) photoVariants.delete(photoVariants.keys().next().value!);
  photoVariants.set(key, variant);
  return variant;
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  // Outside the site gate in proxy.ts: storefront visitors need the site password, panel users their panel session.
  let panel: Promise<boolean> | undefined;
  const panelSignedIn = () => (panel ??= isPanelSignedIn());
  if (!hasSiteAccess(request.cookies.get(siteCookie)?.value) && !await panelSignedIn()) {
    return new Response(null, { status: 404 });
  }
  const requested = request.nextUrl.searchParams.get("foto");
  if (requested !== null && !/^\d{1,9}$/.test(requested)) return new Response(null, { status: 404 });
  const size = request.nextUrl.searchParams.get("boyut");
  const options = {
    photoId: requested === null ? null : Number(requested),
    small: size === "kucuk" || size === "mini",
  };
  const photo = (await getProductPhoto(id, { ...options, includeDraft: false })) ??
    (await panelSignedIn() ? await getProductPhoto(id, { ...options, includeDraft: true }) : undefined);
  if (!photo) return new Response(null, { status: 404 });
  const width = size === "mini" ? 340 : size === "orta" ? 820 : null;
  const { photo: image, final } = width === null ? { photo, final: true } : await photoVariant(photo, width);
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.type,
      // Every upload gets a new photo id, so a named photo never changes.
      "Cache-Control": requested !== null && photo.published && final ? "private, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
