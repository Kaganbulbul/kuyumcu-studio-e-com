import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { isIndexable, privatePaths, siteOrigin } from "@/lib/seo";

// Read at request time: removing SITE_PASSWORD on the host opens the site without a rebuild.
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  if (!isIndexable()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: privatePaths },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
