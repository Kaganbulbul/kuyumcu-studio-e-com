export type Campaign = {
  active: boolean;
  messages: string[];
  target: string;
  startsOn: string;
  endsOn: string;
  color: string;
  icon: string;
};

export type HeroContent = {
  kicker: string;
  title: string;
  emphasis: string;
  description: string;
  button: string;
  imageId: number | null;
  /** Describes an uploaded photo for screen readers and search engines. */
  imageAlt: string;
};

export type BestSellerContent = { active: boolean; title: string; note: string };

export type AssistantReply = { question: string; keywords: string; answer: string };
export type AssistantContent = {
  active: boolean;
  greeting: string;
  replies: AssistantReply[];
  fallback: string;
};

export type SiteContent = {
  campaign: Campaign;
  hero: HeroContent;
  bestSellers: BestSellerContent;
  assistant: AssistantContent;
};

export const campaignMessageLimit = 3;
export const assistantReplyLimit = 6;

export const defaultSiteContent: SiteContent = {
  campaign: { active: false, messages: [], target: "", startsOn: "", endsOn: "", color: "#c0414a", icon: "kalp" },
  hero: {
    kicker: "ALTINYUVA KOLEKSİYONU",
    title: "Altının en",
    emphasis: "sade hâli.",
    description: "Altın bileziklerden gram altına, aradığın parçayı keşfet. Güncel fiyat ve stok için kuyumcuya danış.",
    button: "Koleksiyonu keşfet",
    imageId: null,
    imageAlt: "",
  },
  bestSellers: { active: true, title: "Çok satanlar", note: "" },
  assistant: {
    active: true,
    greeting: "Merhaba, hoş geldin. Aradığın ürünü, bütçeni veya sorunu yaz, hemen yardımcı olayım.",
    replies: [
      { question: "Fiyatlar güncel mi?", keywords: "fiyat, güncel, kur, kaç", answer: "Vitrindeki fiyatlar gün içinde altın kuruna göre yenilenir. Kesin fiyatı mağaza yazışmada onaylar." },
      { question: "Ürün mağazada var mı?", keywords: "stok, var mı, mevcut", answer: "Stok bilgisini mağaza onaylar. Ürün adını yazarsan mesajına ekleyelim." },
      { question: "Nasıl satın alırım?", keywords: "satın, sipariş, almak, ödeme", answer: "Beğendiğin ürünü WhatsApp’tan yaz. Fiyat, stok ve teslim bilgisini mağaza seninle netleştirir." },
      { question: "Mağaza nerede?", keywords: "adres, konum, nerede, yol", answer: "{adres}" },
      { question: "Telefonla ulaşabilir miyim?", keywords: "telefon, ara, numara", answer: "{telefon}" },
    ],
    fallback: "Bunu tam anlayamadım. Ürün adı veya bütçe yazabilir ya da mağazaya WhatsApp’tan sorabilirsin.",
  },
};

export function campaignTargets(categories: string[]) {
  return [
    { value: "", label: "Bağlantı yok" },
    { value: "koleksiyon", label: "Tüm koleksiyon" },
    { value: "cok-satanlar", label: "Çok satanlar" },
    ...categories.map((name) => ({ value: `kategori:${name}`, label: name })),
  ];
}

export const campaignIcons: Record<string, { label: string; path: string }> = {
  kalp: { label: "Kalp", path: "M12 20.5S3.5 15 3.5 8.9C3.5 5.9 5.7 4 8 4c1.800 0 3.200 1 4 2.600C12.800 5 14.200 4 16 4c2.300 0 4.500 1.900 4.500 4.900 0 6.100-8.500 11.600-8.500 11.600Z" },
  yuzde: { label: "Yüzde", path: "M6 18 18 6M8 9.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM16 18.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" },
  hediye: { label: "Hediye", path: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C10 2 6 3 7.500 6c.5 1 2.500 1 4.500 1 2 0 4 0 4.500-1C18 3 14 2 12 7Z" },
  yildiz: { label: "Yıldız", path: "m12 3 2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200l-5.600 3.100 1.200-6.300L3 9.600l6.300-.8z" },
};

/** Black or white, whichever reads better on the chosen colour. */
export function campaignTextColor(color: string) {
  const channel = (start: number) => {
    const value = parseInt(color.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05 ? "#ffffff" : "#000000";
}

const istanbulDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" });

export function isCampaignLive(campaign: Campaign, now = new Date()) {
  const today = istanbulDay.format(now);
  return campaign.active && campaign.messages.length > 0
    && (!campaign.startsOn || campaign.startsOn <= today)
    && (!campaign.endsOn || campaign.endsOn >= today);
}

export function fillReply(answer: string, shop: { address: string; phone: string }) {
  return answer
    .replaceAll("{adres}", shop.address || "Mağaza adresi henüz eklenmedi.")
    .replaceAll("{telefon}", shop.phone || "Telefon numarası henüz eklenmedi.");
}
