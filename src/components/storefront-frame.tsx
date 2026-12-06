import Link from "next/link";
import type { ReactNode } from "react";
import { store } from "@/lib/catalog";
import { getSiteContent, hasBestSellers, listCategories, type ShopSettings } from "@/lib/catalog-store";
import { catalogHref } from "@/lib/catalog-filter";
import { isCampaignLive } from "@/lib/site-content";
import { legalPages } from "@/lib/legal";
import { Assistant } from "./assistant";
import { CampaignBar } from "./campaign-bar";
import { SiteMenu } from "./site-menu";
import styles from "./storefront.module.css";

function campaignHref(target: string, bestSellersShown: boolean) {
  if (target === "koleksiyon") return catalogHref();
  // A hidden or empty best sellers section has no anchor to land on, so the collection takes its place.
  if (target === "cok-satanlar") return bestSellersShown ? "/#cok-satanlar" : catalogHref();
  return target.startsWith("kategori:") ? catalogHref(target.slice("kategori:".length)) : "";
}

export async function StorefrontFrame({ children, settings, productId, content }: {
  children: ReactNode;
  settings: ShopSettings;
  productId?: string;
  content?: Awaited<ReturnType<typeof getSiteContent>>;
}) {
  const { campaign, assistant, bestSellers } = content ?? await getSiteContent();
  const campaignLive = isCampaignLive(campaign);
  const bestSellersShown = campaignLive && campaign.target === "cok-satanlar" && bestSellers.active && await hasBestSellers();
  const categories = await listCategories();
  return (
    <div className={`${styles.preview} ${styles.storefront}`}>
      <a className={styles.skip} href="#icerik">İçeriğe geç</a>
      {campaignLive && <CampaignBar messages={campaign.messages} href={campaignHref(campaign.target, bestSellersShown)} color={campaign.color} icon={campaign.icon} />}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <SiteMenu settings={settings} categories={categories} />
          {/* A plain link on purpose: the logo always reloads the home page, also when it is already open. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className={styles.wordmark} href="/" aria-label={`${store.fullName} ana sayfa`}>
            {store.name.toLocaleUpperCase("tr-TR")}<span>{store.subtitle.toLocaleUpperCase("tr-TR")}</span>
          </a>
          {settings.whatsapp ? (
            <a className={styles.headerAction} href={`https://wa.me/${settings.whatsapp}`}>WhatsApp’tan yaz</a>
          ) : (
            <Link className={styles.headerAction} href="/#iletisim">Bize ulaşın</Link>
          )}
        </div>
      </header>
      {children}
      <footer className={styles.footer}>
        <Link href="/">{store.fullName}</Link>
        <nav aria-label="Yardım ve yasal bilgiler">
          <Link href="/sss">Sık sorulan sorular</Link>
          {legalPages.map((page) => <Link key={page.href} href={page.href} prefetch={false}>{page.title}</Link>)}
        </nav>
      </footer>
      {assistant.active && (
        <Assistant
          content={assistant}
          shop={{ whatsapp: settings.whatsapp, website: settings.website, address: settings.address, phone: settings.phone }}
          productId={productId ?? ""}
          categories={categories}
        />
      )}
    </div>
  );
}
