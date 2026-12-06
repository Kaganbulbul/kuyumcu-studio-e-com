import type { Metadata } from "next";
import { LegalDocument, legalMetadata } from "@/components/legal-document";
import { distanceSaleSections } from "@/lib/legal";

export const metadata: Metadata = legalMetadata("Mesafeli satış ve ön bilgilendirme", "/mesafeli-satis");

export default function Page() {
  return <LegalDocument title="Mesafeli satış ve ön bilgilendirme" sections={distanceSaleSections} />;
}
