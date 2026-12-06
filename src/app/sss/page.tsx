import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { StorefrontFrame } from "@/components/storefront-frame";
import styles from "@/components/storefront.module.css";
import { store } from "@/lib/catalog";
import { getShopSettings, getSiteContent } from "@/lib/catalog-store";
import { fillReply } from "@/lib/site-content";

export const metadata: Metadata = {
  title: `Sık sorulan sorular · ${store.fullName}`,
  description: "Fiyat, stok, satın alma, teslimat ve iade hakkında sık sorulan sorular.",
  alternates: { canonical: "/sss" },
};

// The questions are the assistant's ready replies, so the shop edits both in one place in the panel.
export default async function FaqPage() {
  await connection();
  const [settings, content] = await Promise.all([getShopSettings(), getSiteContent()]);
  const replies = content.assistant.replies.filter((reply) => reply.question && reply.answer);
  return (
    <StorefrontFrame settings={settings} content={content}>
      <main id="icerik" className={styles.legal}>
        <h1>Sık sorulan sorular</h1>
        <div className={styles.faq}>
          {replies.map((reply) => (
            <details key={reply.question}>
              <summary>{reply.question}</summary>
              <p>{fillReply(reply.answer, settings)}</p>
            </details>
          ))}
          <details>
            <summary>İade edebilir miyim, teslimat ne kadar sürer?</summary>
            <p>Cayma hakkı, iade süreci ve teslimat bilgileri <Link href="/iade-ve-teslimat">İade ve teslimat</Link> sayfasında yer alıyor.</p>
          </details>
          <details>
            <summary>Çevrimiçi ödeme güvenli mi?</summary>
            <p>Ödeme, ödeme altyapısı sağlayıcısının güvenli sayfasında yapılır, kart bilgilerin mağazaya iletilmez. Ayrıntılar <Link href="/mesafeli-satis">Mesafeli satış ve ön bilgilendirme</Link> sayfasında.</p>
          </details>
        </div>
        <p>Sorunun cevabı burada yoksa {settings.whatsapp
          ? <a href={`https://wa.me/${settings.whatsapp}`}>WhatsApp’tan yazabilirsin</a>
          : <Link href="/#iletisim">bize ulaşabilirsin</Link>}.</p>
      </main>
    </StorefrontFrame>
  );
}
