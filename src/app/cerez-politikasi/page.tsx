import type { Metadata } from "next";
import { LegalDocument, legalMetadata } from "@/components/legal-document";
import { cookieSections } from "@/lib/legal";

export const metadata: Metadata = legalMetadata("Çerez politikası", "/cerez-politikasi");

export default function Page() {
  return <LegalDocument title="Çerez politikası" sections={cookieSections} />;
}
