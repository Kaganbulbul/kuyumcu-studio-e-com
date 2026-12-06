export type KvkkDetails = { legalName: string; address: string; phone: string; email: string };
export type KvkkSection = { title: string; paragraphs?: string[]; items?: string[] };

const pending = (label: string) => `[${label} mağaza tarafından eklenecek]`;

// İçerik 6698 sayılı Kanun m. 5, 9, 10, 11, 13 ve 14 ile Aydınlatma Tebliği m. 4 ve 5 esas alınarak hazırlandı.
export function kvkkSections(details: KvkkDetails, hosting: string, {
  keepsRequests = false, sellsOnline = false, abroad,
}: { keepsRequests?: boolean; sellsOnline?: boolean; abroad?: "hosting" | "whatsapp" } = {}): KvkkSection[] {
  const onlineSale: KvkkSection[] = sellsOnline ? [{
    title: "3. Çevrimiçi satın aldığında",
    items: [
      "İşlenen veriler: Adın, soyadın, telefon numaran, e-posta adresin, teslimat ve fatura adresin, sipariş ve ödeme işlem bilgileri. Kart bilgilerin mağazaya iletilmez, ödeme kuruluşu tarafından işlenir.",
      "Amaç: Siparişini almak, ödemeyi tamamlamak, ürünü teslim etmek, fatura düzenlemek, iade ve şikâyetlerini yanıtlamak.",
      "Toplama yöntemi: Ödeme adımında doldurduğun form. Veriler kısmen otomatik yolla elde edilir.",
      "Hukuki sebep: Kanun m. 5/2-c (sözleşmenin kurulması ve ifası) ve m. 5/2-ç (vergi ve tüketici mevzuatından doğan hukuki yükümlülük).",
      `Saklama süresi: ${pending("Saklama süresi (vergi mevzuatı için genellikle 10 yıl)")}`,
    ],
  }] : [];
  const n = (index: number) => index + onlineSale.length;
  return [
    {
      title: "1. Veri sorumlusu",
      paragraphs: [
        "Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu’nun (Kanun) 10. maddesi uyarınca, kişisel verilerinin nasıl işlendiği konusunda seni bilgilendirmek için hazırlanmıştır.",
      ],
      items: [
        `Unvan: ${details.legalName || pending("Ticari unvan")}`,
        `Adres: ${details.address || pending("Adres")}`,
        `Telefon: ${details.phone || pending("Telefon")}`,
        `E-posta: ${details.email || pending("E-posta")}`,
      ],
    },
    {
      title: "2. Bize yazdığında veya bizi aradığında",
      items: [
        "İşlenen veriler: Telefon numaran, WhatsApp profilinde görünen adın ve mesajında paylaştığın bilgiler.",
        "Amaç: Sorduğun ürün hakkında fiyat ve stok bilgisi vermek, sorunu yanıtlamak.",
        "Toplama yöntemi: Senin başlattığın WhatsApp mesajı veya telefon görüşmesi. Veriler kısmen otomatik yolla elde edilir.",
        ...(keepsRequests ? [
          "Sohbet: Sohbette WhatsApp’a gönderilecek bir ürün talebi hazırladığında yazdığın ad, sorduğun ürün ve talep zamanı mağaza panelinde 30 gün saklanır, sonra silinir. Adını paylaşmadan da devam edebilirsin. Sohbette yazdığın diğer mesajlar tarayıcında kalır.",
          "Talep bildirimi: Yazdığın ad ve sorduğun ürün, mağazaya WhatsApp Business hizmeti üzerinden bildirilebilir.",
        ] : []),
        "Hukuki sebep: Kanun m. 5/2-c, bir sözleşmenin kurulması veya ifasıyla doğrudan doğruya ilgili olması kaydıyla sözleşmenin taraflarına ait kişisel verilerin işlenmesinin gerekli olması.",
      ],
    },
    ...onlineSale,
    {
      title: `${n(3)}. Siteyi ziyaret ettiğinde`,
      items: [
        "İşlenen veriler: IP adresi, erişim zamanı, istenen sayfa ve tarayıcı bilgisi gibi erişim kayıtları.",
        "Amaç: Sitenin çalışmasını ve güvenliğini sağlamak, teknik arızaları bulmak.",
        "Toplama yöntemi: Sayfa açıldığında sunucu tarafından tamamen otomatik yolla.",
        "Hukuki sebep: Kanun m. 5/2-f, ilgili kişinin temel hak ve özgürlüklerine zarar vermemek kaydıyla veri sorumlusunun meşru menfaatleri için veri işlenmesinin zorunlu olması.",
        "Bu sitede ziyaretçi istatistiği veya analiz aracı kullanılmaz. Yazı tipleri sitenin kendi sunucusundan yüklenir, sayfa açılırken üçüncü taraf bir sunucuya istek gönderilmez.",
        sellsOnline
          ? "Bu sitede üyelik, reklam veya ziyaretçi izleme çerezi yoktur. Kullanılan zorunlu çerezler Çerez politikasında listelenir."
          : "Bu sitede üyelik, ödeme, reklam veya ziyaretçi izleme çerezi yoktur. Oturum çerezi yalnızca mağaza yetkilisi panele giriş yaptığında kullanılır.",
      ],
    },
    {
      title: `${n(4)}. Verilerin aktarılması`,
      items: [
        `Barındırma hizmeti sağlayıcısı: Erişim kayıtları, sitenin yayınlanması ve güvenliği amacıyla ${hosting}.`,
        ...(sellsOnline ? [
          "E-ticaret altyapısı ve ödeme: Sipariş ve ödeme bilgileri, siparişin alınması ve ödemenin tamamlanması amacıyla e-ticaret altyapısı sağlayıcısı (ikas) ve ödeme kuruluşuyla paylaşılır.",
          `Kargo: Ad, telefon ve teslimat adresi, ürünün teslimi amacıyla kargo firmasıyla paylaşılır. ${pending("Kargo firması")}`,
        ] : []),
        "WhatsApp: Mesajlaşmanın yapılabilmesi amacıyla, mesajın WhatsApp hizmeti üzerinden iletilir. WhatsApp’ın kendi gizlilik koşulları da geçerlidir. WhatsApp kullanmak istemezsen mağazayı telefonla arayabilir veya ziyaret edebilirsin.",
        "Yetkili kamu kurumları: Kanunen talep edilmesi hâlinde, hukuki yükümlülüğün yerine getirilmesi amacıyla (Kanun m. 5/2-ç).",
        abroad === "whatsapp"
          ? "Yurt dışına aktarım: Sitenin sunucuları ve veritabanı Türkiye’dedir. Yurt dışında bulunan tek hizmet WhatsApp’tır; WhatsApp’tan yazdığında mesajın ve profil bilgilerin WhatsApp’ın yurt dışındaki sunucularından iletilir. Aktarım Kanun m. 9 uyarınca yapılır. Dayanılan aktarım şartı: " + pending("Aktarım şartı")
          : abroad === "hosting"
          ? "Yurt dışına aktarım: Barındırma ve veritabanı hizmetlerinin sunucuları ile WhatsApp hizmeti yurt dışındadır. Erişim kayıtların, sohbette yazdığın ad ve talep bilgilerin bu nedenle yurt dışına aktarılır. Aktarım Kanun m. 9 uyarınca yapılır. Dayanılan aktarım şartı: " + pending("Aktarım şartı (ör. Kurula bildirilen standart sözleşme)")
          : "Yurt dışına aktarım: Bu hizmetlerin yurt dışındaki sunucuları kullanması hâlinde aktarım Kanun m. 9’a tabidir. Dayanılan aktarım şartı: " + pending("Aktarım şartı"),
      ],
    },
    {
      title: `${n(5)}. Kanunun 11. maddesindeki hakların`,
      paragraphs: ["Veri sorumlusuna başvurarak kendinle ilgili:"],
      items: [
        "Kişisel veri işlenip işlenmediğini öğrenme,",
        "Kişisel verilerin işlenmişse buna ilişkin bilgi talep etme,",
        "Kişisel verilerin işlenme amacını ve bunların amacına uygun kullanılıp kullanılmadığını öğrenme,",
        "Yurt içinde veya yurt dışında kişisel verilerin aktarıldığı üçüncü kişileri bilme,",
        "Kişisel verilerin eksik veya yanlış işlenmiş olması hâlinde bunların düzeltilmesini isteme,",
        "Kanunun 7. maddesinde öngörülen şartlar çerçevesinde kişisel verilerin silinmesini veya yok edilmesini isteme,",
        "Düzeltme, silme ve yok etme işlemlerinin, kişisel verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,",
        "İşlenen verilerin münhasıran otomatik sistemler vasıtasıyla analiz edilmesi suretiyle kendi aleyhine bir sonucun ortaya çıkmasına itiraz etme,",
        "Kişisel verilerin kanuna aykırı olarak işlenmesi sebebiyle zarara uğraman hâlinde zararın giderilmesini talep etme haklarına sahipsin.",
      ],
    },
    {
      title: `${n(6)}. Başvuru`,
      paragraphs: [
        "Taleplerini yazılı olarak veya Kişisel Verileri Koruma Kurulunun belirlediği diğer yöntemlerle yukarıdaki iletişim bilgilerinden veri sorumlusuna iletebilirsin. Başvurular, talebin niteliğine göre en kısa sürede ve en geç otuz gün içinde ücretsiz olarak sonuçlandırılır. İşlemin ayrıca bir maliyet gerektirmesi hâlinde Kurulca belirlenen tarifedeki ücret alınabilir.",
        "Başvurunun reddedilmesi, cevabın yetersiz bulunması veya süresinde cevap verilmemesi hâlinde Kanun m. 14 uyarınca Kurula şikâyette bulunabilirsin.",
      ],
    },
  ];
}

export const kvkkDraftNotice =
  "Taslak metin. Köşeli parantezli alanlar tamamlanmadan ve hukukçu incelemesinden geçmeden gerçek mağazada kullanılmamalıdır.";
