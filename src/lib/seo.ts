import { store } from "./catalog";
import { sitePassword } from "./site-gate";

// The public address search engines see. SITE_URL is set at launch (e.g. https://altinyuva.com);
// Netlify's own URL is the fallback so the netlify.app address still has absolute links.
function originOf(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.hostname === "localhost" ? url.origin : null;
  } catch {
    return null;
  }
}

export function siteOrigin() {
  return originOf(process.env.SITE_URL) ?? originOf(process.env.URL);
}

/**
 * Search engines are let in only when the storefront is open and SITE_URL names its final address.
 * Netlify's own URL alone is not enough, so removing the demo password never indexes the netlify.app copy.
 */
export function isIndexable() {
  const own = process.env.SITE_URL;
  return !sitePassword() && Boolean(own) && siteOrigin() === originOf(own);
}

/** Link preview fields shared by every page; a page's own openGraph replaces the parent's, so it spreads these. */
export function sharePreview(title: string, description: string, image = "/paylasim-gorseli") {
  // Preview images need an absolute address; without one they are left out rather than pointing at localhost.
  const known = siteOrigin() !== null;
  return {
    openGraph: {
      type: "website" as const, locale: "tr_TR", siteName: store.fullName, title, description,
      ...(known && { images: [{ url: image, width: 1200, height: 630, alt: title }] }),
    },
    twitter: { card: known ? "summary_large_image" as const : "summary" as const, title, description, ...(known && { images: [image] }) },
  };
}

/** Pages crawlers have no use for: the shop panel, sign-in, checkout step, APIs and design drafts. */
export const privatePaths = ["/panel", "/giris", "/satin-al/", "/api/", "/tasarim/"];
