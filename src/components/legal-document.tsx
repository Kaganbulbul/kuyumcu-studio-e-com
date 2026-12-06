import type { Metadata } from "next";
import { connection } from "next/server";
import { store } from "@/lib/catalog";
import { StorefrontFrame } from "./storefront-frame";
import styles from "./storefront.module.css";
import { getShopSettings, type ShopSettings } from "@/lib/catalog-store";
import type { KvkkSection } from "@/lib/kvkk";
import { legalDraftNotice, legalTextsApproved } from "@/lib/legal";

/** Metadata for a legal page: drafts stay out of search engines until legalTextsApproved. */
export function legalMetadata(title: string, path: string): Metadata {
  return {
    title: `${title} · ${store.fullName}`,
    alternates: { canonical: path },
    ...(!legalTextsApproved && { robots: { index: false, follow: true } }),
  };
}

// One layout for every legal page; the sections come from src/lib/legal.ts and src/lib/kvkk.ts.
export async function LegalDocument({ title, sections }: { title: string; sections: (settings: ShopSettings) => KvkkSection[] }) {
  await connection();
  const settings = await getShopSettings();
  return (
    <StorefrontFrame settings={settings}>
      <main id="icerik" className={styles.legal}>
        <h1>{title}</h1>
        {!legalTextsApproved && <p className={styles.legalNotice} role="note">{legalDraftNotice}</p>}
        {sections(settings).map(({ title: heading, paragraphs, items }) => (
          <section key={heading}>
            <h2>{heading}</h2>
            {paragraphs?.map((text) => <p key={text}>{text}</p>)}
            {items && <ul>{items.map((text) => <li key={text}>{text}</li>)}</ul>}
          </section>
        ))}
      </main>
    </StorefrontFrame>
  );
}
