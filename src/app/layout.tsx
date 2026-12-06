import type { Metadata } from "next";
import localFont from "next/font/local";
import { store } from "@/lib/catalog";
import { isIndexable, sharePreview, siteOrigin } from "@/lib/seo";
import "./globals.css";

// Subsets of the Google Fonts files with Turkish letters, kept in the repo so the static demo uses the same fonts.
const cormorant = localFont({
  src: [
    { path: "../fonts/cormorant.woff2", weight: "300 700", style: "normal" },
    { path: "../fonts/cormorant-italic.woff2", weight: "300 700", style: "italic" },
  ],
  variable: "--font-cormorant",
  adjustFontFallback: "Times New Roman",
});
const montserrat = localFont({
  src: "../fonts/montserrat.woff2",
  weight: "300 700",
  variable: "--font-montserrat",
  adjustFontFallback: "Arial",
});

// Closed to search engines until SITE_PASSWORD is removed and SITE_URL (or Netlify's URL) is known.
export async function generateMetadata(): Promise<Metadata> {
  const origin = siteOrigin();
  const open = isIndexable();
  // The demo keeps saying it is a demo until the site opens with the shop's own content.
  const description = open
    ? "Bilezik, gram altın, sarrafiye ve mücevherde güncel altın kuruyla fiyatlar. Ürünleri incele, WhatsApp’tan sor veya çevrimiçi satın al."
    : "Yerel kuyumcular için bağımsız vitrin başlangıcı. Tüm ürünler temsili demodur.";
  return {
    ...(origin && { metadataBase: new URL(origin) }),
    title: store.fullName,
    description,
    robots: open ? { index: true, follow: true } : { index: false, follow: false },
    ...sharePreview(store.fullName, description),
  };
}
export default function RootLayout({children}: {children: React.ReactNode}) { return <html lang="tr" className={`${cormorant.variable} ${montserrat.variable}`}><body>{children}</body></html>; }
