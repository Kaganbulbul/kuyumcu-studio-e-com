import type { Metadata } from "next";
import { LegalDocument, legalMetadata } from "@/components/legal-document";
import { returnSections } from "@/lib/legal";

export const metadata: Metadata = legalMetadata("İade ve teslimat", "/iade-ve-teslimat");

export default function Page() {
  return <LegalDocument title="İade ve teslimat" sections={returnSections} />;
}
