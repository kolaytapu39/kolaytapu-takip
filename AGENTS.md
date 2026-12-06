# Kolay Tapu Takip — Proje Şartnamesi (Codex için)

> Bu dosya projenin ana talimatıdır. Codex: her görevde önce bu dosyayı oku, buradaki kurallara uy.
> Arayüz dili **Türkçe**dir. Kod, değişken ve dosya adları İngilizce olabilir; veritabanı tablo/kolon adları aşağıda verildiği gibidir.

## 1. Amaç

Kolay Tapu (Lüleburgaz) emlak ofisi için iç kullanım uygulaması. Broker (ofis sahibi) + en fazla 10 danışman kullanacak.

Temel ihtiyaçlar:
1. Danışmanlar her gün **hangi portföyü hangi müşteriye gezdirdiklerini** telefondan hızlıca kaydeder.
2. Broker, gezen müşterileri, takip tarihlerini ve danışman performansını tek ekrandan izler.
3. Satışlar/kiralamalar ve komisyonlar takip edilir.

## 2. Zorunlu kısıtlar

- **Tamamen ücretsiz** çalışmalı. Ücretli servis, App Store veya Apple Developer hesabı YOK.
- iPhone'a **PWA** olarak kurulacak (Safari → Paylaş → Ana Ekrana Ekle). Android ve masaüstü tarayıcıda da çalışmalı.
- 11 kullanıcı, tek ofis. Aşırı mühendislik yapma; basit, hızlı, okunaklı.

## 3. Teknoloji

| Katman | Seçim |
|---|---|
| Ön yüz | React + Vite + TypeScript |
| Stil | Tailwind CSS (mobil öncelikli) |
| PWA | vite-plugin-pwa (manifest, service worker, ikonlar) |
| Yönlendirme | React Router |
| Veri / Giriş | Supabase (Free plan): Postgres + Auth + Row Level Security |
| İstemci | @supabase/supabase-js |
| Barındırma | Cloudflare Pages (ücretsiz, ticari kullanıma izin veriyor) |

Ortam değişkenleri: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable/anon key). **service_role anahtarı asla ön yüze girmez.**

Klasör yapısı:
```
/src            → uygulama
/supabase/migrations/0001_init.sql   → tüm tablolar, RLS, fonksiyonlar, trigger'lar
/supabase/seed.sql                   → (isteğe bağlı) örnek veri
/public/icons   → PWA ikonları (180, 192, 512 px)
README.md       → kurulum adımları (Türkçe)
```

## 4. Görsel kimlik

- Inter, `#F6F5F1` sayfa zemini, beyaz kartlar, `#1A1A1A` metin ve `#6B675F` ikincil metin kullanın. Renk ve ölçüleri `src/style.css` değişkenlerinden alın.
- Yalnız üç düğme türü kullanın: ana eylem, beyaz kenarlıklı ikincil eylem ve seçim kapsülü/segment. Ekran başına en fazla bir sarı ana eylem kullanın. Tehlikeli eylemleri kırmızı metin bağlantısı olarak gösterin.
- Büyük dokunma alanları (min 44px), alt sekme menüsü, iPhone çentik/safe-area desteği (`env(safe-area-inset-*)`).
- Uygulama adı: **Kolay Tapu Takip**, kısa ad: **KT Takip**.
- Türkçe karakterler (ç ğ ı İ ö ş ü) her yerde düzgün görünmeli; arama büyük/küçük harf ve Türkçe karakter duyarsız olsun (`ilike` + `unaccent` veya istemci tarafında normalize).

## 5. Roller ve yetkiler

- `broker`: her şeyi görür, düzenler, kullanıcı rollerini değiştirir, siler.
- `danisman`:
  - **Portföyler**: tümünü görür (ofis ortak havuzu), ekleyebilir, kendi sorumlu olduklarını düzenleyebilir.
  - **Müşteriler**: yalnızca kendi müşterilerini görür/düzenler.
  - **Gösterimler**: aktif danışman ofis gösterimlerini telefon içermeyen `ofis_gosterimleri()` RPC’siyle görür. Kendi gösterimlerini ekler ve düzenler. Başkasının gösterimi salt okunur özetle açılır.
  - **Satışlar**: yalnızca kendi satışlarını görür; ekleyebilir, `tamamlandi` olanı düzenleyemez.
  - Silme yetkisi yok (silme yerine `pasif`/`iptal` durumu).

Kurallar **Supabase RLS politikalarıyla** uygulanmalı, sadece arayüzde gizlemek yetmez. Yardımcı fonksiyon: `is_broker()` (security definer, `profiles.rol = 'broker'`).

**Müşteri çakışma kontrolü:** Danışman yeni müşteri eklerken telefon numarası başka bir danışmana kayıtlıysa uyarı göster: *"Bu numara {danışman adı} adına kayıtlı."* Müşteri detayını göstermeden. Bunu `musteri_telefon_kontrol(tel text)` adlı security definer RPC fonksiyonuyla yap (yalnızca sahibin adını döndürür). Türkiye cep telefonları `5XXXXXXXXX` (10 hane), uluslararası numaralar `+` ile başlayan E.164 biçiminde normalize edilerek saklanır.

## 6. Giriş ve kullanıcılar

- E-posta + şifre ile giriş. **Magic link kullanma** (iOS'ta PWA ile Safari oturumu ayrıdır, link PWA'yı açmaz).
- Herkese açık kayıt kapalı. Broker kullanıcıları Supabase panelinden ekler (Authentication → Add user).
- `auth.users` tablosuna yeni kayıt gelince trigger ile `profiles` satırı oluşturulur (varsayılan rol `danisman`, `ad_soyad` = e-posta öncesi kısım).
- İlk broker: README'de "SQL Editor'de şu komutu çalıştır" şeklinde `update profiles set rol='broker' where email='...'` örneği ver.
- Oturum kalıcı olsun (uygulama her açılışta şifre sormasın).
- "Şifremi unuttum" akışı: Supabase reset e-postası.

## 7. Veri modeli (Postgres)

Tüm tablolarda: `id uuid pk default gen_random_uuid()`, `created_at timestamptz default now()`, `updated_at` (trigger ile), `created_by uuid references profiles(id) default auth.uid()`.

**profiles**: `id (= auth.users.id)`, `ad_soyad`, `email`, `telefon`, `rol` ('broker' | 'danisman'), `aktif boolean default true`.

**portfoyler**:
`portfoy_no` (otomatik, KT-0001 gibi), `baslik`, `kategori` ('konut','ticari','arsa','tarla'), `islem_tipi` ('satilik','kiralik'), `mahalle`, `adres`, `ada_parsel`, `fiyat numeric`, `m2 numeric`, `oda_sayisi`, `ilan_linki`, `mal_sahibi_ad`, `mal_sahibi_tel`, `sorumlu_id → profiles`, `durum` ('aktif','opsiyonlu','satildi','kiralandi','pasif'), `notlar`.
> Mal sahibi bilgisi yalnızca broker ve sorumlu danışmana görünmeli (ayrı view veya kolon seçimiyle).

**musteriler**:
`ad_soyad`, `telefon` (normalize, unique), `kaynak` ('sahibinden','emlakjet','hepsiemlak','instagram','referans','ofis','tabela','diger'), `aradigi` ('konut','ticari','arsa','tarla'), `islem_tipi` ('satin_alma','kiralama'), `butce_min`, `butce_max`, `bolge_tercihi`, `oda_tercihi`, `sicaklik` ('sicak','ilik','soguk'), `durum` ('aktif','kazanildi','kaybedildi'), `sonraki_takip date`, `danisman_id → profiles`, `notlar`.

**gosterimler** (uygulamanın kalbi):
`tarih timestamptz default now()`, `portfoy_id → portfoyler` (null olabilir), `disaridan_adres text` (ofis portföyünde olmayan ev gezdirildiyse), `musteri_id → musteriler`, `danisman_id → profiles default auth.uid()`, `ilgi` (1–5), `musteri_yorumu`, `sonuc` ('dusunuyor','begendi','begenmedi','tekrar_gezecek','teklif_verdi'), `teklif_tutari numeric`, `takip_tarihi date`, `notlar`.
> Gösterim kaydedilince müşterinin `sonraki_takip` alanı, gösterimdeki `takip_tarihi` ile güncellensin (trigger).

**satislar**:
`portfoy_id`, `musteri_id` (alıcı/kiracı), `danisman_id`, `islem_tipi` ('satis','kiralama'), `tutar numeric`, `alici_komisyon numeric`, `satici_komisyon numeric`, `danisman_payi_yuzde numeric`, `kapora_tarihi date`, `tapu_tarihi date`, `durum` ('kapora','tapu_bekleniyor','tamamlandi','iptal'), `notlar`.
> Hesaplanan alanlar (view): `toplam_komisyon`, `danisman_hakedis`, `ofis_payi`.
> Satış `tamamlandi` olunca portföy durumu otomatik `satildi`/`kiralandi` olsun.

**Supabase notu:** Yeni projelerde tablolar Data API'ye otomatik açılmayabiliyor. Migration'a `authenticated` rolü için gerekli `grant select, insert, update, delete` ifadelerini açıkça ekle; `anon` rolüne hiçbir tabloda yetki verme.

## 8. Ekranlar

Ana menü: **Görevler · Gösterim · Müşteriler · Arsalar · Menü**. Aynı beş öğe geniş ekranda sol kenar çubuğundadır. Broker araçlarına **Menü** üzerinden erişilir.

1. **Görevler**: Açılış ekranı. Hafta şeridi, aylık görev takvimi, hızlı ekleme, geciken görevler ve yarının görevleri. Bugünkü ofis işleri bölümü müşteri takiplerini ve gösterimleri içerir.
2. **Gösterim Ekle** (en önemli ekran — 30 saniyede doldurulabilmeli):
   - Portföy seç (aramalı liste: no, başlık, mahalle) **veya** "Ofis dışı ev" → serbest adres.
   - Müşteri seç (ad/telefon ile ara) **veya** "Yeni müşteri" → sadece ad + telefon ile anında oluştur (çakışma kontrolü çalışır).
   - İlgi: 5 seçenek, Sonuç: kapsüller, Not, Görev olarak hatırlat (varsayılan kapalı). Açıldığında seçilen takip tarihine müşteri ve portföy bağlantılı görev eklenir.
   - Tarih/saat varsayılan "şimdi". Kaydet → başarı ekranında WhatsApp şablonu ve Görevlere dön eylemi.
3. **Müşteriler**: liste + filtre (sıcaklık, durum, takibi geçmiş) + arama. Detayda: bilgiler, **gezdiği evlerin zaman çizelgesi**, tek tuşla Ara (`tel:`) ve WhatsApp (`https://wa.me/90XXXXXXXXXX`).
4. **Portföyler**: liste + filtre (kategori, işlem, durum, danışman). Detayda: **bu evi gezen tüm müşteriler** (tarih, danışman, ilgi, sonuç), toplam gösterim sayısı.
5. **Satışlar**: liste, yeni satış formu, komisyon özeti.
6. **Pano (broker)**:
   - Tarih aralığı seçici (Bugün / Bu hafta / Bu ay / Özel).
   - Danışman bazında tablo: gösterim sayısı, yeni müşteri, teklif, satış adedi, ciro, komisyon.
   - Takibi geciken müşteriler listesi (danışman adıyla).
   - En çok gezdirilen portföyler.
   - Son 20 gösterimin canlı akışı.
7. **Ayarlar**: profilim, şifre değiştir, çıkış. Broker için: kullanıcı listesi, rol/aktiflik değiştirme, **CSV dışa aktarma** (müşteriler, gösterimler, satışlar) — Free planda otomatik yedek olmadığı için.

## 9. Teknik kalite kuralları

- `supabase.rpc(...).select(...)` zincirinde `.order()` ve `.eq()` ile kullanılan her sütunu select listesine ekle.
- Her yeni özellik için otomatik test ekle.
- Tüm Supabase sorguları tek bir `src/lib/api.ts` katmanından geçsin; tipler `src/types.ts`'te.
- Yükleniyor/boş/hata durumları her listede olsun; Türkçe hata mesajları.
- Para birimi `Intl.NumberFormat('tr-TR', {style:'currency', currency:'TRY', maximumFractionDigits:0})`, tarihler `tr-TR`.
- Formlarda Türkiye cep telefonu maskesi (0 5XX XXX XX XX) ve uluslararası telefon girişi. Kaydederken normalize et.
- Liste sayfalarında sayfalama veya "daha fazla yükle" (50'şer).
- iOS PWA: `apple-touch-icon`, `apple-mobile-web-app-capable`, `theme-color #1A1A1A`, `display: standalone`, yeni sürüm gelince "Güncelle" bandı.
- Erişilebilirlik: kontrast, label'lar, büyük yazı.
- `npm run build` hatasız; ESLint + TypeScript strict.
- RLS testleri: README'de danışman A'nın danışman B'nin müşterisini göremediğini doğrulayan adımlar.

## 10. Aşamalar (her aşama ayrı PR)

**Aşama 1 — Temel (MVP)**
Proje iskeleti, PWA, giriş, profiles + rol, migration (tüm tablolar + RLS), Portföyler, Müşteriler, Gösterim Ekle, Bugün ekranı, müşteri/portföy detayındaki gösterim geçmişi.

**Aşama 2 — Broker kontrolü**
Pano, Satışlar + komisyon hesapları, Ayarlar (kullanıcı yönetimi), CSV dışa aktarma.

**Aşama 3 — Konfor**
Supabase'in 7 gün hareketsizlikte durmasını önlemek için GitHub Actions ile 3 günde bir basit sorgu (ping); haftalık yedek (GitHub Actions + `supabase db dump`, repo secret ile); isteğe bağlı web push bildirimleri (iOS 16.4+ ana ekrana eklenmiş PWA'da çalışır) ile takip hatırlatma.

## 11. README'de olması gerekenler (Türkçe, adım adım, teknik bilgisi az biri için)

1. Supabase hesabı aç → yeni proje (bölge: **Frankfurt / eu-central-1**) → SQL Editor'de `0001_init.sql`'i çalıştır.
2. Authentication → Sign-ups kapat → kullanıcı ekle → broker rolünü ata.
3. Cloudflare Pages → GitHub reposunu bağla → build: `npm run build`, çıktı: `dist` → ortam değişkenlerini gir.
4. iPhone'da Safari ile siteyi aç → Paylaş → Ana Ekrana Ekle.
5. Danışmanları ekleme ve RLS'yi test etme.
6. KVKK notu: müşteri telefonları kişisel veridir; giriş ekranının altında kısa bir aydınlatma metni bağlantısı yer alsın (metin broker tarafından doldurulacak, yer tutucu bırak).
