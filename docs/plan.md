# Kuyumcu Studio ürün planı

Yerel kuyumculara, kendi ürünlerini yönetebilecekleri ve müşterileri WhatsApp üzerinden mağazaya yönlendiren web siteleri sunmak.

## Kesin kararlar

- İlk sürüm vitrin ve WhatsApp yönlendirmesi içerir. Pilot olumlu giderse çevrimiçi satış değerlendirilir.
- Ürünleri kuyumcu kendi panelinden günceller.
- Canlı kur Ozan Döviz HAS ALTIN /TL satış sütunundan okunur (demo için; ileride ücretli API alınacak). Vitrin her ziyarette, en fazla 15 saniyede bir kuru okur ve fiyatı göstermeden önce kontrol eder.
- İşçilikli ürünlerde yüzde eklenmez; kâr ek milyemle belirlenir. Gram altın ve sarrafiye grubunda has fiyatın üstüne kuyumcunun panelden seçtiği yüzde eklenir.
- Ani kur değişimlerine karşı sapma payı 3 milyemdir: 585 + 300 milyemli bir ürün güncel kurla hiçbir zaman 585 + 297 milyemin altında fiyat göstermez. Fiyat hedeften 3 milyemden fazla saparsa hemen, aksi halde 10 dakikada bir hedefe çekilir.
- İş modeli tek seferlik site satışı ve ihtiyaç halinde bakım hizmetidir.
- Vitrinde panelden yönetilen kampanya şeridi, çok satanlar bölümü, üstüne gelince değişen ürün kareleri ve sağ altta WhatsApp düğmesi bulunur.
- Müşteri demosu parola korumalı yayımlanır.
- Sohbet ürün talebi için ad alır, WhatsApp mesajını mağaza numarasına hazırlar ve talebi panele kaydeder.
- İlk mağaza Altınyuva Kuyumculuk & Mücevherat. Vitrin renkleri mağaza içinden alındı: antrasit üst şerit ve koyu bölümler, pirinç-altın vurgular, açık mermer zemin. Önceki petrol mavisi A tasarımının yerini aldı. Yazı tipleri ui-ux-pro-max önerisiyle başlıkta Cormorant, metinde Montserrat. Boş aramada kategori önerileri gösterilir.
- Menüde en üstte tam sayfa yenileyen “Ana Sayfa”, kategoriler (“Tümü” ilk), slogan, Google Haritalar bağlantılı konum, iletişim ve “Bizi takip edin” başlıklı Instagram hesabı bulunur. Tarihçe bölümü kaldırıldı.
- Arama Enter ile tüm eşleşen ürünleri listeler. Kategori adı aranırsa o kategori açılır.
- Kuyumcu kategorileri panelden ekler ve siler. İçinde ürün olan kategori silinemez.

## E-ticaret sürümü (bu depo: kuyumcu-studio-e-com)

4 Aralık 2026'da kullanıcının kararları:

- Çevrimiçi satış ikas üzerinden yapılır. Sepet, ödeme ve sipariş ikas'ta yürür. Kuyumcu paneli ve fiyat hesabı bu uygulamada kalır, ürünleri ve fiyatları ikas Admin API ile ikas'a gönderir.
- Ödeme sistemi ikas'ın kendi ödeme altyapısıdır.
- Gerçek ödeme alınmaz, her şey test modunda başlar.

5 Aralık 2026'da deneme modu kuruldu (ikas'a bağlanmadan): üründe "ikas üzerinden çevrimiçi sat" ve stok adedi, vitrinde "Satın al" ve "Tükendi", `/satin-al/[id]` ara sayfası, panelde "Çevrimiçi satış" bölümü ve eşitleme kaydı. Deneme modunda ikas'a hiçbir şey gönderilmez, ara sayfa ödeme alınmadığını yazar. Gerçek bağlantı `src/lib/ikas-sync.ts` içindeki bağlantı nesnesine eklenecek.

Kullanıcının karar vermediği, deneme için seçilen varsayılanlar: stok ürün başına 0–999 adet; çevrimiçi satış için fiyat hesabı zorunlu; vitrin fiyatı ile ikas'a son gönderilen fiyat birebir aynı değilse müşteri ödemeye yönlendirilmez ("Fiyat güncelleniyor"); eşitleme kur fiyatı değiştirdiğinde, ürün kaydında, yayın değişiminde, kâr payı değişiminde ve panelden elle yapılır; çevrimiçi satıştaki ürün satıştan kaldırılıp eşitlenmeden silinemez; 3 parça ve altında vitrinde "Son N parça" yazar.

5 Aralık 2026'da kullanıcının istediği yasal uyum kontrolüyle Cloudflare Web Analytics kaldırıldı (yurt dışı sunucudan betik yüklenmesin diye). Yazı tipleri zaten yerelde. KVKK metninde barındırma (Netlify, ABD), veritabanı (Turso, İrlanda) ve WhatsApp'ın yurt dışında olduğu yazar, aktarım şartı mağaza ve hukukçu tarafından doldurulacak. Kullanım şartlarına telif ihlali bildirim yolu eklendi.

5 Aralık 2026'da kullanıcının kararı: Netlify ve Turso yalnızca temsili verili demo için kalır. Gerçek müşteri verisi Türkiye'deki canlı kurulumda (yerel SQLite, Türkiye'de barındırma) işlenir. Fotoğrafları mağaza kendisi yükler, kullanım hakkı mağazadadır. Canlı kurulumda `KUYUMCU_TR_HOSTING` tanımlanır. Sağlayıcı henüz seçilmedi.

Açık kalanlar: ikas'a fiyat gönderme sıklığı ve ödeme anında kur değişirse ne olacağı, satılacak ürün grupları ve stok, teslimat, taksit, iade, hukuki metinler, vitrinin ikas temasına mı taşınacağı yoksa bu sitede "Satın al" ile ikas ürün sayfasına mı gidileceği, Vercel ücretli planı.

## Mevcut durum

Yerel demo, örnek vitrin, kategori filtresi, ürün detayları, katalog ve sağlık API uçlarını içeriyor. Yerel SQLite kataloğu, otomatik güncelleme komutu ve vitrinde kayıtlı demo fiyatı hazır. Kuyumcu girişi, ürün ve fotoğraf düzenleme, taslak ve yayın kontrolleri, mağaza iletişimi ve WhatsApp bağlantısı yerel demoda hazır. Mağazaya ait gerçek telefon, adres, alan adı ve ürün içerikleri pilot kurulumda girilecek. Arayüz ve sunucu aynı Next.js ve TypeScript uygulamasında.

## Pilot için önerilen kapsam

1. **Vitrin.** Ürün fotoğrafının altında satış fiyatı, onun altında WhatsApp düğmesi görünür. Hazır mesajda ürün adı ve bağlantısı bulunur. Mesajı müşteri gönderir.
2. **Kuyumcu paneli.** Yetkili kullanıcı ürün ekler, fotoğraf ve ürün bilgilerini düzenler, ürünü yayımlar veya vitrinden kaldırır. Mağaza iletişim bilgilerini günceller. Ana sayfada ürün grupları bulunur: gram altın, sarrafiye grubu, bilezik, bileklik, kelepçe, küpe, kolye, yüzük ve setler. Alyanslar yüzük grubundadır. Mağaza adresi Bize ulaşın bölümünde yer alır. Görsel yön lüks bir izlenim vermelidir.
3. **Fiyat kontrolü.** Sistem kur değişikliğinde güncel baz fiyatı hesaplar ve yayındaki fiyatı iki eşiğe göre kontrol eder. Yeni fiyat otomatik yayımlanır. Kur, eski ve yeni fiyat ve tetikleme nedeni değişiklik kaydına yazılır (öneri).
4. **Pilot değerlendirmesi.** Kuyumcunun ürününü kendi başına yayımlayabilmesini ve WhatsApp bağlantısının doğru ürünü ve mağazayı açmasını test ederiz. WhatsApp tıklamaları ilgi göstergesi olarak kullanılabilir. Mesaj sayısını ve satışa dönüşen görüşmeleri mağaza geri bildirimiyle değerlendiririz.

## Milyem ve kur hesabı

Kaynak, kullanıcının paylaştığı el yazısı not ve iki eşikli güncelleme açıklamasıdır; 3 Aralık 2026'da kullanıcı işçilikli ürünlerden %3'ü kaldırıp eşiği 3 milyem yaptı. Örnek kur 6.100 TL/gramdır. 300 milyem ürünün ayar katsayısına 0,300 olarak eklenir.

- Baz fiyat = gram × (ayar milyemi + ek ürün milyemi) ÷ 1.000 × güncel ham has altın kuru.
- İşçilikli ürünlerde hedef vitrin fiyatı = baz fiyat.
- Gram altın ve sarrafiye grubunda hedef vitrin fiyatı = baz fiyat × (1 + kâr payı). Kâr payını kuyumcu panelde (Kur ve fiyat) belirler. Varsayılan %3, izin verilen aralık %0–20'dir ve en fazla iki ondalık girilebilir. Oran kaydedildiğinde bu iki gruptaki fiyatlar güncel kurla hemen yeniden hesaplanır ve değişiklik kaydına "Kâr payı değişti" nedeniyle yazılır.
- Sapma payı = gram × 3 ÷ 1.000 × güncel kur. Yayındaki fiyat hedefin bu kadar altına iner veya üstüne çıkarsa hedef fiyat hemen yayımlanır. Aralıktaki fiyat bir sonraki 10 dakikalık yenilemeye kadar korunur.

| Ürün örneği | Hedef fiyat | Sapma payı (3 milyem) |
|---|---:|---:|
| 22 ayar, 7 g, 916 + 300 milyem | 51.923,20 TL | 128,10 TL |
| 14 ayar, 5 g, 585 + 300 milyem | 26.992,50 TL | 91,50 TL |

22 ayar örneğinde 6.100 TL kurla belirlenen fiyat üzerinden, kur 6.200 TL’ye çıkarsa fiyat 3 milyemlik taban olan 52.644,20 TL'nin altında kalır ve hedef 52.774,40 TL'ye çıkar. Kur bunun yerine 6.000 TL’ye düşerse fiyat sapma payının üstüne çıkar ve hedef 51.072,00 TL'ye düşer. Her iki senaryo aynı başlangıç fiyatından bağımsız hesaplanır.

### Demo katalog girdileri

Kur kaynağının adı ve ek milyem müşteriye gösterilmez. Ayar ve gram gösterilir. Gram ve ayar referansları 1 Aralık 2026'da okundu, ürün fiyatları aktarılmadı.

| Ürün | Ayar, gram | Ek milyem | Gram ve ayar referansı |
|---|---|---:|---|
| Bismark bileklik | 14 ayar, 3,20 g | 300 | [idefix](https://www.idefix.com/14-ayar-altin-bismark-bileklik-5-mm-p-5088837) |
| Yalın kelepçe | 14 ayar, 4,44 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/italyan-14-ayar-altin-kelepce-bilezik) |
| Söz alyans çifti | 14 ayar, 4,78 g | 300 | [Altınbaş E0230](https://www.altinbas.com/urun/altin-klasik-bombeli-ikili-alyans-e0230) |
| Işıltı set | 14 ayar, 10,20 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/telkari-14-ayar-altin-kolye-kupeli-taki-seti) |
| Açık uçlu kelepçe | 14 ayar, 5,29 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/kartiyer-14-ayar-kelepce-altin-bilezik) |
| Burma bilezik | 22 ayar, 15,10 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/burma-22-ayar-altin-bilezik-1510-gr) |
| Halkalı bileklik | 14 ayar, 5,00 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/14-ayar-altin-favori-halkali-bileklik) |
| Top küpe | 14 ayar, 1,83 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/14-ayar-altin-top-kupe-8-mm) |
| Plaka kolye | 14 ayar, 2,35 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/24-cm-capli-isimlik-14-ayar-altin-plaka-kolye) |
| Şövalye yüzük | 14 ayar, 2,39 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/dilimli-sovalye-model-14-ayar-altin-yuzuk) |
| Üçlü set | 14 ayar, 10,10 g | 300 | [Bilezikci](https://www.bilezikci.com/urun/kupe-yuzuk-kolyeli-14-ayar-3lu-altin-set) |
| Ziynet çeyrek, yarım, tam | 22 ayar, 1,754 / 3,508 / 7,016 g | 0 | [Hazine ve Maliye Bakanlığı](https://ms.hmb.gov.tr/uploads/sites/7/2021/05/Sorularla_Cumhuriyet_Altini.pdf) |
| Ata (birlik sikke) | 22 ayar, 7,216 g | 0 | Aynı belge |
| 5 ve 10 gram altın | 24 ayar (995) | 0 | 5 g: [idefix](https://www.idefix.com/5-gr-24-ayar-kulce-altin-p-6337716). 10 g aynı ayarla varsayıldı. |
| 1 gram altın | 24 ayar (995), 1 g | 0 | [idefix](https://www.idefix.com/1-gr-3-adet-24-ayar-kulce-altin-p-6337841) |

Düğüm (22 ayar, 9 g) ve Denge (14 ayar, 2,5 g) mevcut temsili değerlerini korur, 300 ek milyemle fiyatlanır.

### Açık kararlar: kampanya ve WhatsApp

Kampanya şimdilik yalnızca duyurudur, fiyatı değiştirmez. Talep bildirimi için Business Platform hesabı ve gönderen numara açılmadı.

### Entegrasyondan önce açık kalanlar

- Kullanıcının verdiği [Ozan Döviz altın sayfası](https://www.ozandoviz.com/caltin.php), tabloyu `goldpagedataredis.php` adresine yaptığı POST isteğinden dolduruyor. Tek deneme isteğinde JSON verisinde `ALTIN` anahtarlı `HAS ALTIN /TL` satırı ve `alis`, `satis` alanları doğrulandı. `995 HAS` ayrı bir satır. Bu, sitenin kullandığı veri adresidir. Resmî API sözleşmesi ve üretimde düzenli kullanım koşulları doğrulanmadı.
- Kontrol sıklığı 10 dakika. Kuyumcu, HAS ALTIN /TL satırındaki Satış sütununu seçti.
- Nihai fiyat yuvarlama kuralı. Kullanıcının isteğiyle demoda sarrafiye ve gram altına da aynı formül uygulanır, kâr payını kuyumcu panelden değiştirir. Bu iki gruptaki ek milyem 0 değeri varsayımdır.
- Kur alınamadığında son geçerli vitrin fiyatı korunuyor ve son başarısız okuma panelde gösteriliyor.

Kur okuma ve iki eşikli hesap kodu hazır. Geliştirici `node --experimental-strip-types scripts/has-altin-kontrol.mts` ile tek kur isteği yapıp örnek fiyatı hesaplayabilir. Hesapta geçici yuvarlama en yakın kuruşa, yarım kuruşta yukarıdır. Güncelleme komutu başarılı kur gözlemlerini katalogda saklar, 10 dakikada bir fiyatları hedefe döndürür ve vitrinin okuduğu veritabanına yazar. Üretim çalıştırma ortamı açık.

## Mimari ve teslim önerisi

İlk müşteride aynı kod tabanından mağaza başına ayrı kurulum ve ayrı veri alanı değerlendirilir. Bu yaklaşım, müşterilerin alan adı, marka ve verilerini bağımsız teslim etmeye uygun bir başlangıç olabilir. Birden fazla mağazayı tek panelden yönetme ihtiyacı oluşursa ortak yönetim seçeneği yeniden değerlendirilir. Barındırma, alan adı ve hesap sahipliği ile bakım kapsamı ilk teslimden önce belirlenir.

İş sırası vitrin ve WhatsApp akışı, giriş ve katalog paneli, örnek ürünle fiyat kuralı, pilot doğrulaması şeklindedir. İlk müşteri görüşmesinde marka, fotoğraflar, ürün alanları ve mağazanın WhatsApp numarası da alınır.

## KVKK aydınlatma metni

`/kvkk` sayfası 6698 sayılı Kanun ve Aydınlatma Tebliği'nin asgari içeriğine göre hazırlanmış taslaktır. Unvan, adres, telefon ve e-posta panelden gelir. Gerçek mağazada yayından önce yurt dışı aktarım şartı (Kanun m. 9), barındırma sağlayıcısı ve mağazanın WhatsApp dışındaki veri işleme süreçleri hukukçuyla tamamlanmalıdır. Metin: `src/lib/kvkk.ts`.
