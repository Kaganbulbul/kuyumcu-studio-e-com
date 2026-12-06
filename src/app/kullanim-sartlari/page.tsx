import type { Metadata } from "next";
import { LegalDocument, legalMetadata } from "@/components/legal-document";
import { termsSections } from "@/lib/legal";

export const metadata: Metadata = legalMetadata("Kullanım şartları", "/kullanim-sartlari");

export default function Page() {
  return <LegalDocument title="Kullanım şartları" sections={termsSections} />;
}
