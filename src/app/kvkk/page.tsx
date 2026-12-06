import type { Metadata } from "next";
import { LegalDocument, legalMetadata } from "@/components/legal-document";
import { kvkkSections } from "@/lib/kvkk";

export const metadata: Metadata = legalMetadata("KVKK aydınlatma metni", "/kvkk");

// Real customer data is processed only on the live install in Turkey (KUYUMCU_TR_HOSTING = provider name).
// Without it the text describes the representative demo on Netlify and Turso.
export default function KvkkPage() {
  const trHosting = process.env.KUYUMCU_TR_HOSTING?.trim();
  const hosting = trHosting
    ? `Türkiye’deki sunucularda barındırma hizmeti veren ${trHosting} ile paylaşılır`
    : "barındırma hizmeti sağlayıcısı Netlify (ABD) ve veritabanı hizmeti sağlayıcısı Turso (sunucu konumu İrlanda) ile paylaşılır";
  return (
    <LegalDocument
      title="KVKK aydınlatma metni"
      sections={(settings) => kvkkSections(settings, hosting, {
        keepsRequests: true, sellsOnline: true, abroad: trHosting ? "whatsapp" : "hosting",
      })}
    />
  );
}
