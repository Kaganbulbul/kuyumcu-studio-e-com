import type { KvkkDetails, KvkkSection } from "./kvkk";

// Taslak yasal metinler. 6502 sayılı Tüketicinin Korunması Hakkında Kanun, Mesafeli Sözleşmeler
// Yönetmeliği (RG 27.11.2014, 29188; 01.01.2026'da yürürlüğe giren m. 12-13 değişiklikleri dahil) ve 6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun
// esas alınarak hazırlandı. Köşeli parantezli alanlar mağaza ve hukukçu tarafından tamamlanmalıdır.

export type LegalDetails = KvkkDetails;

const pending = (label: string) => `[${label} mağaza tarafından eklenecek]`;

/**
 * Set to true only after the shop's lawyer approves all five texts. Until then every legal page shows
 * the draft notice, stays out of search engines (noindex) and out of the sitemap.
 */
export const legalTextsApproved = false;

export const legalDraftNotice =
  "Taslak metin. Köşeli parantezli alanlar tamamlanmadan ve hukukçu incelemesinden geçmeden gerçek mağazada kullanılmamalıdır.";

/** Shown before payment on products the shop marked in the panel after legal approval. */
export const withdrawalExemptNote =
  "Bu ürünün fiyatı altın piyasasındaki dalgalanmalara bağlı olarak değiştiği için cayma hakkı kapsamı dışındadır (Mesafeli Sözleşmeler Yönetmeliği m. 15/1-a). Ürün ayıplı çıkarsa yasal hakların saklıdır.";

export const legalPages = [
  { href: "/kullanim-sartlari", title: "Kullanım şartları" },
  { href: "/mesafeli-satis", title: "Mesafeli satış ve ön bilgilendirme" },
  { href: "/iade-ve-teslimat", title: "İade ve teslimat" },
  { href: "/kvkk", title: "KVKK aydınlatma metni" },
  { href: "/cerez-politikasi", title: "Çerez politikası" },
] as const;

function sellerItems(details: LegalDetails) {
  return [
    `Unvan: ${details.legalName || pending("Ticari unvan")}`,
    `Adres: ${details.address || pending("Adres")}`,
    `Telefon: ${details.phone || pending("Telefon")}`,
    `E-posta: ${details.email || pending("E-posta")}`,
    `MERSİS veya vergi numarası: ${pending("MERSİS / vergi numarası")}`,
    `KEP adresi: ${pending("KEP adresi")}`,
    `Bağlı olunan meslek kuruluşu: ${pending("Oda ve sicil bilgisi")}`,
  ];
}

const disputes =
  "Uyuşmazlıklarda, Ticaret Bakanlığınca her yıl ilan edilen parasal sınırlar içinde tüketicinin yerleşim yerindeki veya işlemin yapıldığı yerdeki tüketici hakem heyetine, bu sınırların üzerinde tüketici mahkemesine başvurulabilir. Başvurular e-Devlet üzerinden Tüketici Bilgi Sistemi (TÜBİS) ile de yapılabilir.";

export function termsSections(details: LegalDetails): KvkkSection[] {
  return [
    {
      title: "1. Taraflar ve kapsam",
      paragraphs: [
        "Bu şartlar, aşağıda bilgileri yer alan satıcının işlettiği bu sitenin kullanımına ilişkindir. Siteyi kullanarak bu şartları kabul etmiş sayılırsın.",
      ],
      items: sellerItems(details),
    },
    {
      title: "2. Ürün ve fiyat bilgileri",
      items: [
        "Altın ürünlerin fiyatları gün içinde altın kuruna göre değişir. Sitedeki fiyatlar düzenli olarak yenilenir ve vergiler dahildir.",
        "Çevrimiçi siparişte bağlayıcı fiyat, ödeme adımında onayladığın fiyattır. WhatsApp veya telefonla sorulan fiyatlar, mağaza siparişi onaylayana kadar bilgi amaçlıdır.",
        "Ürün sayfalarında ayar, gram ve ölçü bilgileri belirtilir. Fotoğraflarda ışık ve ekran ayarına bağlı küçük renk farkları olabilir.",
      ],
    },
    {
      title: "3. Sipariş",
      items: [
        "Çevrimiçi satın alınabilen ürünlerde ödeme, ödeme altyapısı sağlayıcısının güvenli ödeme sayfasında yapılır. Sipariş, ödemenin onaylanmasıyla kurulur.",
        "Satış koşulları için Mesafeli satış ve ön bilgilendirme ile İade ve teslimat sayfalarına bakabilirsin.",
      ],
    },
    {
      title: "4. Fikri haklar ve içerik bildirimi",
      paragraphs: [
        "Sitedeki marka, logo, metin ve fotoğraflar satıcıya veya lisans verenlerine aittir. İzinsiz kopyalanamaz ve ticari amaçla kullanılamaz.",
        `Sitedeki bir içeriğin telif hakkını veya başka bir hakkını ihlal ettiğini düşünüyorsan, içeriğin bağlantısını ve hakkının sahibi olduğunu gösteren bilgiyi ${details.email ? `e-posta (${details.email})` : pending("İçerik bildirimi için e-posta")} ile bildirebilirsin. Bildirim incelenir, hukuka aykırı bulunan içerik en geç 24 saat içinde yayından kaldırılır.`,
      ],
    },
    {
      title: "5. Sorumluluk ve bağlantılar",
      items: [
        "Satıcı, sitenin kesintisiz çalışması için makul özeni gösterir. Bakım veya teknik arıza nedeniyle site geçici olarak erişilemeyebilir.",
        "WhatsApp ve ödeme sayfası gibi üçüncü taraf hizmetlerinin kendi kullanım ve gizlilik koşulları geçerlidir.",
      ],
    },
    {
      title: "6. Kişisel veriler ve çerezler",
      paragraphs: ["Kişisel verilerin KVKK aydınlatma metnine, çerez kullanımı Çerez politikasına göre işlenir."],
    },
    {
      title: "7. Değişiklikler ve uyuşmazlıklar",
      paragraphs: [
        "Satıcı bu şartları güncelleyebilir. Güncel metin bu sayfada yayımlandığı andan itibaren geçerlidir. Bu şartlara Türk hukuku uygulanır.",
        disputes,
      ],
    },
  ];
}

export function distanceSaleSections(details: LegalDetails): KvkkSection[] {
  return [
    {
      title: "Siparişe özel metin",
      paragraphs: [
        "Siparişine özel ön bilgilendirme formu ve mesafeli satış sözleşmesi, ödeme adımında ürün, fiyat ve teslimat bilgilerinle birlikte gösterilir ve onayına sunulur. Aşağıdaki metin bu belgelerin genel çerçevesidir.",
      ],
    },
    { title: "1. Satıcı", items: sellerItems(details) },
    {
      title: "2. Konu",
      paragraphs: [
        "Bu sözleşme, alıcının sitede elektronik ortamda sipariş verdiği ürünün satışı ve teslimine ilişkin tarafların hak ve yükümlülüklerini, 6502 sayılı Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümlerine göre düzenler.",
      ],
    },
    {
      title: "3. Ürün, fiyat ve ödeme",
      items: [
        "Ürünün temel nitelikleri (ayar, gram, ölçü), adedi ve vergiler dahil toplam fiyatı ödeme adımında gösterilir.",
        "Altın fiyatları kura göre değiştiği için fiyat, siparişi onayladığın anda kesinleşir.",
        "Ödeme, ödeme altyapısı sağlayıcısının güvenli sayfasında yapılır. Kart bilgilerin satıcıya iletilmez.",
        "Kargo ücretsizdir. Başka ek ücret varsa ödeme adımında gösterilir.",
        `Taksit seçenekleri: ${pending("Taksit koşulları")}`,
      ],
    },
    {
      title: "4. Teslimat",
      items: [
        "Ürün, siparişin kurulmasından itibaren en geç 30 gün içinde alıcının bildirdiği adrese teslim edilir.",
        `Teslimat şekli ve süresi: ${pending("Kargo firması, tahmini süre ve mağazadan teslim seçeneği")}`,
        "Ürün alıcıya teslim edilene kadar satıcının sorumluluğundadır ve kargo sigortası altındadır.",
        "Teslim sırasında paketi kontrol etmeni, hasarlı pakette kargo görevlisine tutanak tutturmanı öneririz.",
      ],
    },
    {
      title: "5. Cayma hakkı",
      paragraphs: [
        "Cayma hakkının süresi, kullanımı ve istisnaları İade ve teslimat sayfasında açıklanmıştır.",
      ],
    },
    { title: "6. Uyuşmazlıklar", paragraphs: [disputes] },
  ];
}

export function returnSections(details: LegalDetails): KvkkSection[] {
  // Yönetmelik m. 11: bildirim yazılı olarak veya kalıcı veri saklayıcısı ile yapılır; telefon yeterli değildir.
  const contact = [details.email && `e-posta (${details.email})`, details.address && `posta (${details.address})`]
    .filter(Boolean).join(" veya ") || pending("Cayma bildirimi için e-posta ve posta adresi");
  return [
    {
      title: "1. Teslimat",
      items: [
        "Siparişler, siparişin kurulmasından itibaren en geç 30 gün içinde teslim edilir.",
        `Hazırlık ve kargo süresi: ${pending("Tahmini hazırlık ve kargo süresi")}`,
        "Kargo ücretsizdir.",
        "Ürün sana teslim edilene kadar mağazanın sorumluluğundadır ve kargo sigortası altındadır.",
      ],
    },
    {
      title: "2. Cayma hakkı",
      items: [
        "Ürünü teslim aldığın günden itibaren 14 gün içinde gerekçe göstermeden ve cezai şart ödemeden sözleşmeden cayabilirsin.",
        `Cayma bildirimini süre dolmadan yazılı olarak ${contact} yoluyla iletebilirsin. Telefonla bildirim yeterli değildir.`,
        "Bildirimden itibaren 14 gün içinde ürünü geri göndermelisin. Faturayı ve varsa sertifikayı eklemen işlemi hızlandırır.",
        "Ürünü işleyişine ve kullanım talimatına uygun kullandıysan, olağan kullanımdan doğan değişiklik ve bozulmalardan sorumlu değilsin.",
        "Ödediğin tüm tutar, ürünün iade için belirtilen kargo firmasına teslim edildiği tarihten itibaren 14 gün içinde, ödeme yaptığın araca uygun şekilde, tek seferde ve sana masraf çıkarmadan iade edilir.",
        `İade kargosu: Ürünü ${pending("İade için anlaşmalı kargo firması")} ile gönderirsen sana ücret yansıtılmaz. Kargo firması belirtilmemişse de iade ücreti istenmez. Bulunduğun yerde bu firmanın şubesi yoksa ürün senden ek masraf alınmadan teslim alınır.`,
      ],
    },
    {
      title: "3. Cayma hakkının kullanılamadığı durumlar",
      paragraphs: ["Mesafeli Sözleşmeler Yönetmeliği m. 15 uyarınca, örneğin şu ürünlerde cayma hakkı kullanılamaz:"],
      items: [
        "Fiyatı finansal piyasalardaki dalgalanmalara bağlı olarak değişen ve satıcının kontrolünde olmayan mallar.",
        "Bu istisnanın uygulandığı ürünler, ürün sayfasında ve ödeme adımından önce “cayma hakkı kapsamı dışındadır” notuyla ayrıca belirtilir. Not bulunmayan ürünlerde cayma hakkın geçerlidir.",
        "İsim yazdırma, ölçüye göre yapma gibi alıcının isteği veya kişisel ihtiyaçları doğrultusunda hazırlanan ürünler.",
      ],
    },
    {
      title: "4. Ayıplı ürün",
      paragraphs: [
        "Ürün ayıplı çıkarsa 6502 sayılı Kanun m. 11 uyarınca sözleşmeden dönme, ayıp oranında bedel indirimi, ücretsiz onarım veya ayıpsız misliyle değişim haklarından birini seçebilirsin. Bunun için bizimle iletişime geçmen yeterlidir.",
      ],
    },
    { title: "5. Uyuşmazlıklar", paragraphs: [disputes] },
  ];
}

export function cookieSections(): KvkkSection[] {
  return [
    {
      title: "1. Kullandığımız çerezler",
      paragraphs: ["Bu sitede reklam, pazarlama veya üçüncü taraf takip çerezi kullanılmaz. Yalnızca sitenin çalışması için zorunlu olanlar vardır:"],
      items: [
        "kuyumcu_site: Site parolayla korunduğu dönemde girişi hatırlar. Süre: 30 gün. Zorunlu.",
        "kuyumcu_panel: Yalnızca mağaza yetkilisi panele girdiğinde oturumu tutar. Süre: 8 saat. Zorunlu.",
      ],
    },
    {
      title: "2. Tarayıcıda tutulan bilgiler",
      items: [
        "Sohbet geçmişi ve kampanya şeridini kapatma tercihin tarayıcının oturum depolamasında tutulur. Sekmeyi kapattığında silinir, sunucuya gönderilmez.",
      ],
    },
    {
      title: "3. Ziyaret istatistikleri",
      paragraphs: ["Bu sitede ziyaret istatistiği veya analiz aracı kullanılmaz."],
    },
    {
      title: "4. Ödeme sayfası",
      paragraphs: ["Çevrimiçi ödeme adımı ödeme altyapısı sağlayıcısının sayfasında gerçekleşir. O sayfada sağlayıcının kendi çerez politikası geçerlidir."],
    },
    {
      title: "5. Neden onay istemiyoruz",
      paragraphs: [
        "Yalnızca zorunlu çerezler kullanıldığı için ayrıca onay istenmez. İleride onaya tabi bir çerez eklenirse, kullanılmadan önce onayın alınır.",
        "Çerezleri tarayıcının ayarlarından istediğin zaman silebilirsin. Zorunlu çerezleri engellersen giriş gerektiren bölümler çalışmayabilir.",
      ],
    },
  ];
}
