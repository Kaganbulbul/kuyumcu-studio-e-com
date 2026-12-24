import { createHmac, timingSafeEqual } from "node:crypto";

// When SITE_PASSWORD is set, the whole storefront asks for it first (demo for customers).
// Without it, the site is open, as in local development and tests.
export const siteCookie = "kuyumcu_site";
export const siteCookieSeconds = 30 * 24 * 60 * 60;

export function sitePassword() {
  return process.env.SITE_PASSWORD || null;
}

/** Changing the password signs every visitor out. */
export function siteToken(password: string) {
  return createHmac("sha256", password).update("kuyumcu-site-access-v1").digest("hex");
}

export function hasSiteAccess(cookieValue: string | undefined) {
  const password = sitePassword();
  if (!password) return true;
  const expected = Buffer.from(siteToken(password));
  const actual = Buffer.from(cookieValue ?? "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Only same-site paths, so the sign-in page cannot send visitors elsewhere. */
export function safeReturnPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  // Parsed as a browser would: it drops tabs and line breaks and reads a backslash as "/".
  const base = "http://site.invalid";
  if (!URL.canParse(value, base)) return "/";
  const url = new URL(value, base);
  const path = url.pathname + url.search + url.hash;
  return url.origin === base && !path.startsWith("//") ? path : "/";
}
