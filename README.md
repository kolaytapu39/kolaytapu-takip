# Kolay Tapu Takip

Lüleburgaz Kolay Tapu ofisinin portföy, müşteri, gösterim ve takip kayıtları için mobil uygulama. Uygulama Görevler ekranında açılır. Ana menüde Gösterim, Müşteriler, Arsalar ve Menü bulunur. iPhone’a Safari’den ana ekran uygulaması olarak eklenebilir.

## 1. Ücretsiz Supabase projesini oluşturun

1. [Supabase](https://supabase.com/dashboard) panelinde hesap açın. **New project** ile yeni bir proje oluşturun.
2. **Free** planı ve **Frankfurt (eu-central-1)** bölgesini seçin. Veritabanı şifresini güvenli bir yerde saklayın.
3. Sol menüde **SQL Editor → New query** seçin. GitHub’da [0001_init.sql](supabase/migrations/0001_init.sql) dosyasını açıp tamamını kopyalayın. Sorgu alanına yapıştırıp **Run** düğmesine basın. Bu işlemi yeni projede bir kez yapın.
4. Supabase panelindeki **Connect** veya **Settings → Data API** bölümünden **Project URL** değerini alın. **Settings → API Keys** bölümünden **Publishable key** değerini kopyalayın. Eski bir projede **anon public** anahtarı da çalışır. `service_role` anahtarını, gizli API anahtarını ve veritabanı şifresini GitHub Actions değişkenlerine veya depoya eklemeyin.

## 2. Kaydı kapatın ve ilk broker’ı atayın

1. **Authentication → Sign In / Providers** bölümüne girin. E-posta sağlayıcısını açık bırakın ve **Allow new users to sign up** seçeneğini kapatıp kaydedin.
2. **Authentication → Users → Add user → Create new user** ile broker’ın e-posta adresini ve bir başlangıç şifresi girin. **Auto Confirm User** seçeneğini işaretleyin. Her yeni kullanıcı için profil kaydı otomatik açılır.
3. **SQL Editor → New query** alanında aşağıdaki e-posta adresini broker hesabının adresiyle değiştirip **Run** düğmesine basın. Görünen adı da dilerseniz bu sorgudaki örnekle değiştirin.

   ```sql
   update public.profiles
   set rol = 'broker', ad_soyad = 'Ad Soyad'
   where email = 'broker@ornek.com'
   returning email, ad_soyad, rol;
   ```

4. Sonuçta adresin yanında `broker` yazdığını kontrol edin. Sonuç boşsa **Authentication → Users** listesindeki adresi kontrol edin.

## 3. GitHub Pages’te yayınlayın

Türkiye’de `*.pages.dev` adreslerine TFF kararı nedeniyle erişim engeli uygulandığından uygulama GitHub Pages’te yayınlanır.

1. GitHub’da `kolaytapu-takip` deposunun görünürlüğünü **Public** olarak ayarlayın. **Settings → Pages → Build and deployment → Source** alanında **GitHub Actions** seçin.
2. **Settings → Secrets and variables → Actions → Variables → New repository variable** yolunu izleyin. Supabase’den aldığınız **Project URL** değerini `VITE_SUPABASE_URL`, **Publishable key** veya **anon public** anahtarını `VITE_SUPABASE_ANON_KEY` adıyla ekleyin.
3. `main` dalına yapılan push dağıtımı başlatır. Elle başlatmak için **Actions → GitHub Pages → Run workflow** yolunu izleyip `main` dalını seçin. Dağıtım tamamlanınca [uygulamayı açın](https://kolaytapu39.github.io/kolaytapu-takip/).
4. Supabase’de **Authentication → URL Configuration** bölümünü açın. **Site URL** olarak `https://kolaytapu39.github.io/kolaytapu-takip/` adresini kaydedin. **Redirect URLs** listesine şu iki adresi ekleyin:
   - `https://kolaytapu39.github.io/kolaytapu-takip/`
   - `https://kolaytapu39.github.io/kolaytapu-takip/**`
5. Broker hesabıyla giriş yapın. **Şifremi unuttum** akışında e-postadaki bağlantı tarayıcıda yeni şifre belirleme sayfasını açar. Şifreyi değiştirdikten sonra ana ekran uygulamasında yeni şifreyle giriş yapın. Supabase’in varsayılan e-posta hizmeti proje ekibindeki adreslerle sınırlı olabilir. Ofis kullanıcılarına yenileme e-postası göndermek için **Authentication → SMTP Settings** bölümünde ofisin SMTP ayarlarını kullanın.

## 4. iPhone’a ekleyin

1. [GitHub Pages yayın adresini](https://kolaytapu39.github.io/kolaytapu-takip/) iPhone’da **Safari** ile açın.
2. **Paylaş → Ana Ekrana Ekle** seçeneğine dokunun. Görünüyorsa **Web Uygulaması Olarak Aç** seçeneğini açık bırakın ve **Ekle**’ye dokunun.
3. Ana ekrandaki **KT Takip** simgesinden uygulamayı açın ve e-posta ile şifrenizi girin. Sonraki açılışlarda oturum korunur. Gösterim kaydetmek ve ofis kayıtlarını görmek için internet bağlantısı gerekir.
4. Uygulamada **Yeni sürüm hazır** uyarısı görünürse, açık formu kaydedip **Güncelle**’ye dokunun.

## 5. Danışman ekleme

1. Supabase **SQL Editor** üzerinden [0004_profil_ad.sql](supabase/migrations/0004_profil_ad.sql) dosyasını bir kez çalıştırın.
2. Broker, Supabase panelinde **Authentication → Users → Add user → Create new user** yolunu izler. Danışmanın e-posta adresini ve geçici şifresini girer, **Auto Confirm User** seçeneğini işaretler ve hesabı oluşturur. Yeni hesabın rolü otomatik olarak `danisman` olur. Bu işlem için e-posta servisi gerekmez.
3. Broker geçici şifreyi danışmana güvenli bir kanaldan iletir. Danışman uygulamaya e-posta adresi ve geçici şifresiyle giriş yapar.
4. Danışman **İlk giriş: kendi şifreni belirle** ekranında ad soyadını kontrol eder ve en az 8 karakterli yeni şifresini iki kez girer. Kaydettikten sonra **Görevler** ekranı açılır. Daha sonra **Ayarlar** sayfasından ad soyadını ve şifresini değiştirebilir.

### Danışman erişimini doğrulayın

1. İki deneme danışmanı oluşturun. Danışman A ile giriş yapın, bir deneme portföyü ve müşteri oluşturun. Portföye bir mal sahibi adı yazın. Sonra **Gösterim** ile müşteriyi o portföye bağlayın. Gösterimin **Görevler → Bugünkü ofis işleri** bölümünde, müşteri detayında ve portföy geçmişinde göründüğünü kontrol edin.
2. Çıkış yapıp danışman B ile giriş yapın. A’nın portföyü listede görünür. Mal sahibi bilgisi ve portföyü düzenleme düğmesi görünmez. A’nın gösterimi Takvim’de ve portföy geçmişinde görünür, dokununca salt okunur özet açılır. A’nın müşterisinin ofis kartında gösterim geçmişi açılır. Müşterinin özel detay adresi ve telefonu B’ye kapalı kalır.
3. B ile yeni müşteri eklerken A’nın deneme telefonunu girin. Telefon sahibinin bağlı olduğu danışmanın adını içeren uyarıyı görmelisiniz. Müşteri detayları gizli kalmalıdır.
4. Broker ile giriş yapın. Müşterinin ve gösterimin göründüğünü, portföy detayında mal sahibi bilgisinin açıldığını kontrol edin. Deneme müşterisini veya portföyü broker hesabıyla silebilirsiniz.

## 6. KVKK metnini tamamlayın

Müşteri telefonları kişisel veridir. Giriş ekranındaki **KVKK aydınlatma metni** bağlantısı şimdilik bir yer tutucu açar. Ofis kullanıma başlamadan önce broker kendi aydınlatma metnini hazırlayıp `src/main.tsx` dosyasındaki `Disclosure` bileşenine ekletmelidir.

## Bilgisayarda çalıştırma

1. Node.js 22 LTS kurun ve terminalde proje klasörünü açın.
2. `.env.example` dosyasını `.env` adıyla kopyalayın. Supabase proje adresini ve yayınlanabilir anahtarı girin.
3. Sırasıyla `npm ci` ve `npm run dev` çalıştırıp terminalde gösterilen adresi açın.
4. Üretim çıktısı için `npm run build`, kod kontrolü için `npm run lint` çalıştırın. Derlenmiş uygulamayı yerelde görmek için `npm run preview` kullanın.

Cloudflare Pages gibi alan adının kökünden yayın yapan ortamlarda build değişkeni olarak `VITE_BASE=/` ayarlayın.

## Sahibinden ilanlarını aktarma

1. Supabase **SQL Editor** üzerinden [`0002_sahibinden.sql`](supabase/migrations/0002_sahibinden.sql) dosyasını bir kez çalıştırın. Yeni kurulumda önce `0001_init.sql` dosyasını çalıştırın.
2. Bir bilgisayarda Sahibinden **Ofisim → İlanlar → İlan Transferi → Dosya oluşturarak transfer et** ekranını açın. Tüm ilanları seçin, SMS onayını tamamlayın ve hazırlanan ZIP dosyasını indirin.
3. Kolay Tapu Takip'e broker hesabıyla giriş yapın. **Ayarlar → Sahibinden'den İçe Aktar** sayfasında ZIP dosyasını seçip **İçe aktar** düğmesine basın. İşlem tamamlanana kadar sayfayı açık tutun.
4. Özette eklenen, güncellenen ve pasife alınan ilanları kontrol edin. Danışmanı bulunamayan ilanlara bu ekrandan veya ilan detayından danışman atayın.

ZIP dosyası tarayıcıda açılır. Supabase Storage'a her ilanın ilk görseli, en uzun kenarı en fazla 900 piksel olan JPEG kapak olarak yüklenir. Kapakların bağlantıları herkese açık okunabilir. Yalnızca `ilanBilgileri_….json` dosyasıyla da aktarım yapılabilir. Bu seçenekte mevcut kapaklar korunur, yeni ilanlar yer tutucuyla görünür.

Her aktarım ofisin tam ilan listesini temsil eder. Dosyada bulunmayan ilanlar pasif olur. Bu ilanlara **İlanlar → İlan durumu → Pasif** filtresinden ulaşılır. JSON dosyasındaki **İlan no** alanı kaynak kodudur. Gerçek Sahibinden numarası varsa başlıkla eşleşen `sahibinden_danisman_eslesme` kaydından alınır. Bu tabloya broker yetkisiyle başlık, danışman adı ve varsa gerçek ilan numarası eklenebilir.

## Arsalar ve müteahhitler

1. Supabase **SQL Editor** üzerinden [0006_kat_karsiligi.sql](supabase/migrations/0006_kat_karsiligi.sql) dosyasını, önceki migration’ların ardından bir kez çalıştırın.
2. [0013_arsa_satilik.sql](supabase/migrations/0013_arsa_satilik.sql) dosyasını önceki migration’ların ardından çalıştırın. Eski oran ve talepler bir serbest metin alanında birleştirilir. **Arsalar** ekranında **Kat karşılığı** için talepleri, **Satılık** için fiyatı girin. Müteahhitlere **Menü → Müteahhitler** üzerinden ulaşın.
3. Detayda mahalle, arsa alanı ve arsa sahibine verilecek paya göre eşleşmeleri inceleyin. **Sunum ekle** ile görüşmeyi kaydedin. Aynı arsa ve müteahhit daha önce eşleştirilip sunum kaydı oluşturulduysa form uyarı gösterir.
4. Yetkiyi denemek için danışman A ile telefon ve not içeren bir arsa veya müteahhit kaydedin. Danışman B ile **Ofis** listesinden detayını açın. Telefon, özel notlar ve düzenleme seçeneği görünmemeli. İki danışman sunum geçmişini görebilmeli. Broker hesabıyla telefon, notlar ve düzenleme seçeneği erişilebilir olmalı.

## Ofis takvimi

Yeni bir Supabase kurulumunda [0007_ofis_gosterimleri.sql](supabase/migrations/0007_ofis_gosterimleri.sql) dosyasını önceki migration’ların ardından çalıştırın. Takvim tüm aktif kullanıcılara ofis gösterimlerini açar. **Sadece benim** düğmesi takvimi kendi kayıtlarınıza sınırlar.

### Adım 2 · Broker kontrolü

Önceki migration’lardan sonra [0008_satis_tamamlanma_tarihi.sql](supabase/migrations/0008_satis_tamamlanma_tarihi.sql) dosyasını Supabase SQL Editor’de çalıştırın. Dönem özetleri tamamlanmış satış ve kiralamaları tamamlanma tarihine göre sayar. Eski tamamlanmış kayıtlarda tapu tarihi, o da boşsa migration öncesindeki son güncelleme zamanı kullanılır.

### Adım 7 · Kazançlarım ve satış onayı

Uygulamayı güncellemeden önce [0015_satis_onayi.sql](supabase/migrations/0015_satis_onayi.sql) dosyasını önceki migration’ların ardından Supabase SQL Editor’de çalıştırın. Danışman için başlangıç payı gerekiyorsa broker, Supabase **Table Editor → profiles** üzerinden `varsayilan_danisman_payi_yuzde` alanına yüzdeyi girebilir. Alan boşsa yeni satışın payı sıfırdan başlar.

1. Danışman olarak **Menü → Ayarlar → Satışlar ve komisyon** üzerinden bir satış kaydedin. Satışın **Menü → Kazançlarım → Onay bekleyen** bölümünde göründüğünü kontrol edin.
2. Broker olarak **Menü → Broker → Onay bekleyenler** üzerinden satışı açın. Payı ve komisyonları kontrol edip **Onayla ve tamamla** düğmesine basın. Portföy, işlem tipine göre **Satıldı** veya **Kiralandı** durumuna geçer. Satış, tamamlandığı ayın kazancına ve Pano’ya yansır.
3. Broker olarak tamamlanmış satışta **Düzelt** düğmesini kullanın ve gerekçeyi girin. Tutar, komisyon ve pay değişiklikleri satış detayında, ilgili ayın satışları altında ve Excel çalışma kitabındaki **Satış düzeltmeleri** sayfasında görünür.

## Takip hatırlatmaları ve WhatsApp

Supabase **SQL Editor** üzerinden [0009_whatsapp_sablonlari.sql](supabase/migrations/0009_whatsapp_sablonlari.sql) dosyasını önceki migration’ların ardından bir kez çalıştırın. Dört hazır şablon eklenir. Broker, **Ayarlar → WhatsApp şablonları** bölümünden bunları yönetebilir.

**Görevler → Bugünkü ofis işleri → Müşteri takipleri** bölümü, Türkiye saatine göre vadesi gelen aktif müşterileri gösterir. Danışman kendi müşterilerini, broker tümünü görür. **Ertele** seçilen süreyi bugünden itibaren hesaplar. **Tamamlandı** takip tarihini temizler. WhatsApp mesajını açmadan önce düzenleyebilirsiniz.

Yetkiyi denemek için danışman A’nın aktif bir müşterisinin takip tarihini bugüne ayarlayın. Danışman B ile müşteri takiplerinde bu kaydın görünmediğini, müşteri detay bağlantısında telefon ve notlara erişilemediğini ve Ayarlar’da şablon yönetiminin görünmediğini doğrulayın. Broker hesabıyla kaydın danışman adıyla göründüğünü ve şablonların düzenlenebildiğini kontrol edin.

## Dayanıklılık migration’ı

Önceki migration’ların ardından [0010_dayaniklilik.sql](supabase/migrations/0010_dayaniklilik.sql)
dosyasını Supabase SQL Editor’de çalıştırın. Broker, **Menü → Sistem hataları** bölümünde son
200 kaydı görebilir ve tüm hata kayıtlarını temizleyebilir.

## Testleri yerelde çalıştırma

Node.js 22 LTS, Docker ve Supabase CLI 2.72.7 gerekir. Testler için GitHub veya üretim Supabase anahtarı kullanmayın.

```bash
npm ci
npm run lint
npm test
supabase start
# Testleri tekrar çalıştırmadan önce yerel veritabanını test verilerine döndürür.
supabase db reset --local
set -a
source <(supabase status -o env)
set +a
export VITE_SUPABASE_URL="$API_URL"
export VITE_SUPABASE_ANON_KEY="$ANON_KEY"
supabase test db
npm run test:rls
npx playwright install chromium
npm run test:e2e
npm run build
```

`supabase db reset --local` yerel Supabase verisini siler, migration’ları yeniden uygular ve
`supabase/seed.sql` dosyasından bir broker, iki danışman ve örnek ofis kayıtları oluşturur.
Playwright yerel Supabase’e bağlanır ve uygulamayı 4173 portunda başlatır. İlk giriş testi yerel
danışman A’nın şifresini değiştirir. Paketi yeniden çalıştırmadan önce yerel test verisini sıfırlayın.

## Sık hatalar

- **Docker bağlantısı kurulamadı.** Docker’ı başlatın ve `docker info` komutuyla erişimi doğrulayın.
- **Port zaten kullanımda.** Yerel Supabase için 54321 ve 54322, Playwright için 4173 portunu kontrol edin.
- **Supabase bağlantısı yapılandırılmadı.** Aynı terminalde yerel API URL’sini ve anon anahtarını yukarıdaki
  komutlarla aktarın. Hata kayıtları oturum açıldıktan sonra kaydedilir ve broker bunları Ayarlar’da görebilir.
- **Playwright tarayıcıyı bulamıyor.** `npx playwright install chromium` komutunu çalıştırın. Linux’ta
  sistem kitaplığı eksikse `npx playwright install --with-deps chromium` kullanın.
- **İlk giriş veya test hesabı parolası hatası.** Yalnız test için kullanılan yerel veritabanında
  `supabase db reset --local` komutuyla seed verilerini yeniden yükleyin.
- **RPC filtreleme veya sıralama hatası.** `select(...)` listesinde `order()` ve `eq()` ile kullanılan
  her sütunun yer aldığını kontrol edin.

## Görevler ve takvim hatırlatmaları

Supabase SQL Editor’de [0011_gorevler.sql](supabase/migrations/0011_gorevler.sql) dosyasını önceki migration’ların ardından çalıştırın. **Görevler** sekmesinde bir gün seçin ve **+ Görev** ile tarih, saat, hatırlatma, öncelik ve isteğe bağlı bağlantıları kaydedin. Hızlı ekleme kutusuna yazıp Enter’a basarak seçili güne görev ekleyebilirsiniz. Metinde `14:00` gibi bir saat varsa görevin saatine yazılır. Görevler rozeti, kendi bugünkü ve geciken açık görevlerinizi gösterir.

Önceki migration’ların ardından [0019_takvim_dosyalari.sql](supabase/migrations/0019_takvim_dosyalari.sql) dosyasını çalıştırın. **iPhone takvimime ekle** ile dosyayı hazırlayın. Ardından on dakika geçerli **Takvimde aç** bağlantısına ve açılan ekranda **Ekle**'ye dokunun. iPhone ve iPad’de bağlantı Safari’yi açar. Safari açılmazsa **Bağlantıyı kopyala** düğmesine dokunup adresi Safari’ye yapıştırın. Saatli etkinlikler 30 dakika sürer. Saatsiz etkinlikler tüm gün görünür. Hatırlatmayı telefonun takvim uygulaması verir. Görev düzenlendiğinde takvimdeki etkinliği de güncelleyin. **Google Takvim'e ekle** bağlantısı etkinlik düzenleyicisini açar ve hatırlatmayı Google Takvim'de seçebilirsiniz.

Broker, danışman görünümünü değiştirebilir, **Kime** alanından görev atayabilir ve **Ayarlar → Excel'e aktar → Hepsini indir** ile çalışma kitabının **Görevler** sayfasını alabilir.


## Gösterimden takip görevi

[0012_yaklasan_gorevler.sql](supabase/migrations/0012_yaklasan_gorevler.sql), [0013_arsa_satilik.sql](supabase/migrations/0013_arsa_satilik.sql) ve [0014_gosterim_gorevi.sql](supabase/migrations/0014_gosterim_gorevi.sql) dosyalarını bu sırayla uygulayın. Yeni gösterimde **Görev olarak hatırlat** kapalı başlar. Açıp tarih seçtiğinizde saatsiz görev, gösterimle birlikte kaydedilir.

## Tasarım kuralları

- Inter, açık zemin, beyaz kart ve ince ayırıcı kullanın. Renkleri ve ölçüleri `src/style.css` içindeki değişkenlerden alın.
- Üç düğme türü kullanın: sarı ana eylem, beyaz kenarlıklı ikincil eylem, seçim kapsülü veya segment. Ekranda en fazla bir sarı ana eylem olsun. Silme eylemini kırmızı metinle gösterin.
- Dokunma hedeflerini en az 44 px yapın. İnce çizgili SVG simgeleri kullanın ve yalnız simge içeren düğmelere erişilebilir ad verin.

## Gösterim raporu ve broker kazancı

Önce 0021 dahil önceki güncellemeleri uygulayın. Ardından Supabase SQL Editor’de sırasıyla [0022_broker_kazanci.sql](supabase/migrations/0022_broker_kazanci.sql) ve [0023_gosterim_raporu.sql](supabase/migrations/0023_gosterim_raporu.sql) dosyalarını çalıştırın. Bu iki güncelleme yalnızca okuma işlevleri ekler.

**Menü → Broker → Gösterim raporu** ekranında dönem seçin. Özel aralıkta iki tarih de dahildir. Günün veya danışmanın toplamına dokunarak ziyaretleri açın. Broker Excel’e aktarabilir. Danışman doğrudan `/raporlar/gosterim` adresini açarsa yalnız kendi satırını görür.

**Kazançlarım → Benim** broker için tüm ofis paylarını ve kendi danışmanlık hakedişlerini toplar. **Ofis toplamı** tüm komisyonları gösterir. Tek bir kişi seçildiğinde yalnız danışmanlık hakedişi hesaplanır. Onaylanan işlem beklenen tarihe göre listelenir. Tahsilat kaydedilince bekleyenlerden çıkar ve tamamlanma ayının kazancına girer.
