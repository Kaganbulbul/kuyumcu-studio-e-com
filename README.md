# Kuyumcu Studio
Yerel kuyumculara yönelik bağımsız web projesi. İlk mağaza: Altınyuva Kuyumculuk & Mücevherat. Ürünler hâlâ temsili demodur.

## Çalıştırma
Node.js 22 ve npm ile kuruldu.
```sh
npm ci
npm run build
npm run preview
```
Yerel demo: http://localhost:3100. Önizleme, sayfaları üretim derlemesinden sunar.

Kod geliştirirken ayrı bir portta `npm run dev -- --port 3101` çalıştırılabilir.

## Kontroller
```sh
npm run lint
npm run build
npm run test:panel
npm run test:chat
npm run test:ikas
```
Üretim sunucusu: `npm run start -- --hostname 127.0.0.1 --port 3100`.

## Yapı
- `src/app`: sayfalar ve `/api/health`, `/api/products` uçları.
- `src/components`: kategori filtresi ve temsili ürün çizimleri.
- `src/lib/catalog.ts`: değiştirilebilir demo marka/katalog.
- `src/app/globals.css`: renk, tipografi ve responsive düzen.
- `src/fonts`: Cormorant ve Montserrat alt kümeleri (Türkçe harfler dahil, OFL lisanslı). Next.js `next/font/local` ile, şifreli demo ise aynı dosyaları şifreleyerek kullanır.
- `.claude/skills/ui-ux-pro-max`: arayüz işlerinde kullanılan tasarım skill’i (MIT, nextlevelbuilder/ui-ux-pro-max-skill).
- `docs/plan.md`: karar statüleri, kapsam ve görüşme soruları.

Katalog ve fiyat geçmişi yerel SQLite dosyasında saklanır.

## Kuyumcu paneli

```sh
node --experimental-strip-types scripts/setup-panel.mts
```

Yerel önizlemede [kuyumcu panelini](http://localhost:3100/panel) aç ve `.data/panel-password` içindeki parolayı kullan. Komut mevcut parolayı korur. Parola yeni oluşturulduysa önizlemeyi yeniden başlat. Panelde ürün, fotoğraf ve fiyat girdileri düzenlenebilir, ürün taslakta tutulabilir veya yayımlanabilir. Mağaza iletişimi bölümünde WhatsApp numarasını ülke koduyla, site adresini HTTPS ile gir. Site adresi eklenirse WhatsApp mesajına ürünün bağlantısı da eklenir.

Panel bölümleri: Özet (çevrimiçi satış ve stok göstergeleri, az kalan ve tükenen ürün uyarıları, stok değeri), Ürünler ve stok (arama, sayaçlı hızlı süzme, stok ve fiyata göre sıralama, satırdan stok −/+ veya adet yazma, hızlı yayın, ürün başına 6 fotoğraf, çevrimiçi satışta olmayan ürünü listeden silme), Kategoriler (ekleme, içinde ürün olmayanı silme; ürün formunda “Yeni kategori ekle” seçeneği), Çok satanlar (seçim ve sıra), Kampanya (üst şerit, tarih aralığı), Ana sayfa (giriş metni ve fotoğrafı), WhatsApp yanıtları, Mağaza bilgileri (adres, telefon, WhatsApp, Instagram), Kur ve fiyat. Vitrinde yönetim çubuğu yoktur, panele `/panel` adresinden yazarak gidilir; vitrinde panele bağlantı yoktur. Kampanya yalnızca duyurudur, fiyat hesabını değiştirmez.

Sağ alttaki düğme panelde yazılan hazır yanıtları ve katalog fiyatlarını sitede gösterir, ad alıp WhatsApp mesajını hazırlar. Yanıtlar kurallıdır, yapay zekâ hizmeti kullanılmaz. WhatsApp içindeki otomatik yanıt bu kodda yoktur.

### Yerel fotoğraf yükleme

```sh
node --experimental-strip-types scripts/import-photos.mts .data/photos
```

Dosya adı `ürün-kimliği-sıra.webp` biçimindedir. Klasördeki `urunler.json` ürün metinlerini de günceller. Müşteri görüşmesi için toplanan örnek fotoğraflar başka mağazalara aittir, `.data` içinde tutulur ve Git'e eklenmez. Adresleri `.data/photos/kaynaklar.json` dosyasındadır. Yayından önce mağazanın kendi fotoğraflarıyla değiştirilmelidir.

Üretim çalıştırmasında panel girişi için en az 5 karakterli `KUYUMCU_ADMIN_PASSWORD` ortam değişkeni kullanılır. Üretimde web ve kur kontrolü aynı kalıcı SQLite dosyasını kullanmalıdır.

### Vercel ve Turso ile yayın (ücretsiz planlar)

Uygulama `TURSO_DATABASE_URL` tanımlıysa kataloğu Turso'da, tanımlı değilse yerel SQLite dosyasında tutar. Şema ilk istekte kurulur. Fotoğraflar veritabanında saklanır ve tarayıcıda gönderilmeden önce küçültülür, çünkü Vercel istek başına yaklaşık 4,5 MB kabul eder. [`vercel.json`](vercel.json) sunucuyu Dublin’de (`dub1`) çalıştırır. Turso’nun Vercel entegrasyonunda Frankfurt olmadığı için veritabanı da Dublin’dedir; sunucu ile veritabanı aynı bölgede olmalıdır. Turso, `PRAGMA user_version` yazımına ve `group_concat(... ORDER BY ...)` sözdizimine izin vermez, şema sürümü bu yüzden `schema_version` tablosunda tutulur.

Vercel ortam değişkenleri:

- `TURSO_DATABASE_URL` ve `TURSO_AUTH_TOKEN`: Turso veritabanı adresi ve anahtarı.
- `KUYUMCU_ADMIN_PASSWORD`: En az 5 karakterli panel parolası.
- `SITE_PASSWORD`: Tanımlıysa vitrin önce bu parolayı sorar (`/giris`). Panel, kur yenileme ve sağlık adresi hariçtir. Aynı IP’den 15 dakikada 10 hatalı denemeden sonra site ve panel girişi kilitlenir.
- `CRON_SECRET`: En az 20 karakterli rastgele değer. Kur yenileme adresini korur.
- `KUYUMCU_TR_HOSTING`: Yalnızca Türkiye'deki canlı kurulumda, barındırma sağlayıcısının adıyla tanımlanır (örneğin `Natro`). KVKK metni o zaman sunucuların Türkiye'de olduğunu ve yurt dışında yalnızca WhatsApp kaldığını yazar. Tanımlı değilse metin temsili demoyu (Netlify, ABD; Turso, İrlanda) anlatır.
- `SITE_URL`: Sitenin herkese açık HTTPS adresi (örneğin `https://magaza.com`). Canonical, `sitemap.xml` ve `robots.txt` bu adresi kullanır; tanımlı değilse Netlify'ın `URL` değeri kullanılır. Arama motorlarına açılma kendiliğinden olur: `SITE_PASSWORD` tanımlı değilse ve adres biliniyorsa sayfalar `index, follow` alır, `robots.txt` panel, giriş, satın alma, API ve tasarım sayfalarını kapatır. Parola tanımlıyken site `noindex` kalır, `robots.txt` her şeyi kapatır, site haritası boş döner.

Kur, `/api/kur-yenile` adresiyle yenilenir. [`kur-yenile.yml`](.github/workflows/kur-yenile.yml) bu adresi 10 dakikada bir çağırır. GitHub deposunda `SITE_URL` değişkeni (örneğin `https://proje.vercel.app`) ve aynı `CRON_SECRET` gizli değeri tanımlanmalıdır. Zamanlanmış GitHub işleri yalnızca `main` dalından çalışır, GitHub bunları birkaç dakika geciktirebilir. Depoda 60 gün hareket olmazsa GitHub zamanlamayı durdurur. GitHub zamanlaması saatlerce hiç çalışmayabildiği için vitrin ziyaretleri de kuru okur: son okuma 15 saniyeden eskiyse sayfa canlı kuru okuyup fiyatları kontrol ettikten sonra açılır. Açık kalan ana sayfa ve ürün sayfası, sekme görünürken 15 saniyede bir sessizce yenilenir (kaydırma, menü ve sohbet korunur); sekme arka plandayken yenilenmez, geri dönülünce hemen yenilenir. Sohbet de ürün fiyatlarını 15 saniyeden eskiyse yeniden yükler. `KUYUMCU_VISIT_QUOTES=off` bu ziyaret kontrolünü kapatır (testler sabit kurla çalışır).

Vercel'in ücretsiz Hobby planı kişisel ve ticari olmayan kullanım içindir. Gerçek mağaza yayınından önce plan yeniden değerlendirilmelidir.

### Netlify ile yayın (e-ticaret sürümü)

E-ticaret sürümü, ticari kullanıma izin veren Netlify ücretsiz planında yayımlanır: `https://altinyuvamucevherat-e-com.netlify.app`, panel `/panel`. Yayın `npm run deploy` ile bu bilgisayardan yapılır. Komut, Netlify'ın Linux sunucuları için veritabanı (libsql) ve fotoğraf (sharp) modüllerinin Linux sürümlerini ekler, sonra derleyip yayımlar. Ortam değişkenleri yukarıdakilerle aynıdır ve Netlify'da gizli değer olarak tutulur. Netlify'ın ekip girişi koruması kapalıdır, siteyi `SITE_PASSWORD` korur. Ücretsiz planda sunucu bölgesi seçilemez, veritabanı Dublin'de olduğu için sayfalar Vercel'e göre daha yavaş açılır. Ücretsiz planın aylık kullanım hakkı aşılırsa site ay sonuna kadar durabilir.

### Paylaşılabilir panel demosu

[`render.yaml`](render.yaml) GitHub deposundan ayrı bir Render web servisi ve 1 GB kalıcı disk oluşturur. Blueprint, Render hesabında onaylandığında ücretli servis başlar. Demo SQLite veritabanı ilk açılışta temsili katalogla oluşturulur. Panelde kaydedilen ürünler ve yüklenen fotoğraflar sonraki dağıtımlarda da kalır.

Servisin HTTPS adresine `/panel` ekleyerek giriş ekranını paylaş. Render, demo parolasını ayrı olarak üretir. Servisin **Environment** bölümünde `KUYUMCU_ADMIN_PASSWORD` değerini bulabilirsin. Aynı panel bağlantısını ve parolayı kullanan ziyaretçiler ortak demo kataloğunu düzenler. Mevcut GitHub Pages vitrini kendi şifreli dosyalarını sunmaya devam eder.

## Demo fiyatlarını güncelleme

```sh
node --experimental-strip-types scripts/refresh-prices.mts
```

Bu komut Ozan Döviz Has Altın Satış verisini bir kez okur ve demo fiyatlarını günceller. `npm run prices` açık kaldığı sürece kuru 10 dakikada bir okur ve fiyatları hedefe döndürür: işçilikli ürünlerde gram × (ayar + ek milyem) × kur, gram altın ve sarrafiye grubunda buna panelin Kur ve fiyat bölümünde seçilen yüzde eklenir. Komuta saniye cinsinden başka bir aralık da verilebilir. 10 dakikadan sık okumalarda aradaki okumalar yalnızca fiyat hedeften 3 milyemden fazla saparsa fiyatı değiştirir. Web sunucusu ve güncelleme komutu aynı dizinden çalıştığında `.data/catalog.sqlite` dosyasını paylaşır. Başka bir dosya kullanmak için iki süreçte de aynı mutlak `KUYUMCU_DB_PATH` değerini ver. Kur alınamadığında kaydedilmiş fiyat korunur. 22 demo ürününün tamamı hesaplanır.
 Başka projeden dosya, hesap veya secret taşınmadı. Çizimler ve marka örnektir; gerçek satış/fiyat/iletişim içermez.
Tek uygulama seçimi [Next.js kurulum dokümanını](https://nextjs.org/docs/app/getting-started/installation) temel alır. Next.js + TypeScript tanıdık kalırken ayrı servis işletme ihtiyacını erteler.


## Parola korumalı müşteri demosu

```sh
npm run demo
```

Komut, yerel paneldeki yayımlanmış ürünleri, fotoğrafları, kampanyayı ve mağaza bilgilerini okur, her sayfayı ve fotoğrafı AES-256-GCM ile şifreleyip `demo-korumali/` klasörüne yazar. Git'e yalnızca kilit ekranı ve şifreli dosyalar girer. `main` dalına gönderilince GitHub Action bunları yayımlar ve açık dosya bulursa yayını durdurur.

Parola ilk çalıştırmada `.data/demo-parola` dosyasına yazılır, Git'e girmez. Müşteri `…/kuyumcu-studio/#anahtar=PAROLA` bağlantısıyla parola yazmadan girer. Bağlantının `#` sonrası sunucuya gönderilmez, tarayıcı girişi hatırlar. Geniş ekranda alt bilgideki düğme demoyu kilitler, telefonda bu düğme gösterilmez. Şifreli dosyalar herkese açık olduğu için parola uzun tutulmalıdır. Parolayı değiştirmek için `.data/demo-parola` ve `.data/demo-tuz` dosyalarını silip komutu yeniden çalıştır. Eski bağlantıyı bilen kişi, Git geçmişindeki eski şifreli dosyaları açabilir.

Demo fiyatları komutun çalıştığı andaki hâliyle kalır. Sohbet ve WhatsApp düğmesi çalışır.

GitHub Pages vitrininin sonuna `panel/` ekleyerek panel demosunu aynı vitrin parolasıyla açabilirsin. Ürünler ekranında örnek ürün ekleme, düzenleme, bir fotoğraf yükleme ve tarayıcıda kayıt tutma denenebilir. Diğer panel bölümleri örnek ekranlar sunar. Vitrin yayını, paylaşılan katalog ve WhatsApp talep kayıtları sunucu tarafındaki panelde yönetilir.

## WhatsApp talep bildirimi

Sohbette “WhatsApp’ta gönder” düğmesine basılınca talep panele kaydedilir. Business Platform kuruluysa mağaza numarasına “… kişisine … bilgisi gönderildi” bildirimi gider. Ziyaretçinin kendi mesajı bundan bağımsız olarak WhatsApp'tan gelir.

1. Meta geliştirici hesabında WhatsApp Business Platform uygulaması aç ve mağaza numarasından farklı bir gönderen numara ekle. WhatsApp'ta kullanılan bir numara silinmeden gönderen olarak kaydedilemez.
2. Türkçe bir şablon onaylat. Örnek gövde: `Bilgi: {{1}} kişisine {{2}} bilgisi gönderildi.`
3. `.env.local` dosyasına ekle ve sunucuyu yeniden başlat: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE`, isteğe bağlı `WHATSAPP_TEMPLATE_LANGUAGE` (varsayılan `tr`).
4. Panelde Talepler bölümünden deneme bildirimi gönder.
