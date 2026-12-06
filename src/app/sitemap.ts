import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listCatalogProducts } from "@/lib/catalog-store";
import { legalPages, legalTextsApproved } from "@/lib/legal";
import { isIndexable, siteOrigin } from "@/lib/seo";

// Only published products; drafts never appear. Empty while the site is closed to crawlers.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = siteOrigin();
  if (!isIndexable() || !origin) return [];
  const products = await listCatalogProducts();
  return [
    { url: `${origin}/`, changeFrequency: "daily", priority: 1 },
    ...products.map((product) => ({
      url: `${origin}/urun/${encodeURIComponent(product.id)}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    { url: `${origin}/sss`, changeFrequency: "monthly", priority: 0.4 },
    // Draft legal texts are not offered to search engines until the lawyer approves them.
    ...(legalTextsApproved ? legalPages : []).map((page) => ({ url: `${origin}${page.href}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
}
