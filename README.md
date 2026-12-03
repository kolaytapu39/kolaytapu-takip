# Kolay Tapu Takip

Lüleburgaz Kolay Tapu ofisinin portföy, müşteri, gösterim ve takip kayıtları için mobil uygulama. İlk sürümde Bugün, Gösterim Ekle, Müşteriler ve Portföyler ekranları bulunur. iPhone’a Safari’den ana ekran uygulaması olarak eklenebilir.

## 1. Ücretsiz Supabase projesini oluşturun

1. [Supabase](https://supabase.com/dashboard) panelinde hesap açın. **New project** ile yeni bir proje oluşturun.
2. **Free** planı ve **Frankfurt (eu-central-1)** bölgesini seçin. Veritabanı şifresini güvenli bir yerde saklayın.
3. Sol menüde **SQL Editor → New query** seçin. GitHub’da [0001_init.sql](supabase/migrations/0001_init.sql) dosyasını açıp tamamını kopyalayın. Sorgu alanına yapıştırıp **Run** düğmesine basın. Bu işlemi yeni projede bir kez yapın.
4. Supabase panelindeki **Connect** veya **Settings → Data API** bölümünden **Project URL** değerini alın. **Settings → API Keys** bölümünden **Publishable key** değerini kopyalayın. Eski bir projede **anon public** anahtarı da çalışır. `service_role` anahtarını, gizli API anahtarını ve veritabanı şifresini Cloudflare değişkenlerine veya GitHub’a eklemeyin.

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

## 3. Cloudflare Pages’te yayınlayın

1. [Cloudflare](https://dash.cloudflare.com/) panelinde **Workers & Pages → Create application → Pages → Connect to Git** yolunu izleyin. GitHub hesabınızı bağlayıp `kolaytapu-takip` deposunu seçin.
2. Üretim dalı olarak `main` seçin. Kurulum ekranında aşağıdaki değerleri girin. Depo kök dizini ayarını boş bırakın.

   | Ayar | Değer |
   | --- | --- |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | `NODE_VERSION` | `22` |
   | `VITE_SUPABASE_URL` | Supabase Project URL |
   | `VITE_SUPABASE_ANON_KEY` | Supabase Publishable key veya eski anon public anahtarı |

3. **Save and Deploy** düğmesine basın. Yayın tamamlanınca verilen `https://…pages.dev` adresini açın. Değişkenleri sonradan eklerseniz yeni bir dağıtım başlatın.
4. Supabase’de **Authentication → URL Configuration** bölümüne dönün. **Site URL** olarak tam Pages adresini yazın. Aynı adresi **Redirect URLs** listesine de ekleyin. Böylece şifre yenileme e-postası doğru siteyi açar.
5. Broker hesabıyla giriş yapın. **Şifremi unuttum** akışında e-postadaki bağlantı tarayıcıda yeni şifre belirleme sayfasını açar. Şifreyi değiştirdikten sonra ana ekran uygulamasında yeni şifreyle giriş yapın. Supabase’in varsayılan e-posta hizmeti proje ekibindeki adreslerle sınırlı olabilir. Ofis kullanıcılarına yenileme e-postası göndermek için **Authentication → SMTP Settings** bölümünde ofisin SMTP ayarlarını kullanın.

## 4. iPhone’a ekleyin

1. Yayın adresini iPhone’da **Safari** ile açın.
2. **Paylaş → Ana Ekrana Ekle** seçeneğine dokunun. Görünüyorsa **Web Uygulaması Olarak Aç** seçeneğini açık bırakın ve **Ekle**’ye dokunun.
3. Ana ekrandaki **KT Takip** simgesinden uygulamayı açın ve e-posta ile şifrenizi girin. Sonraki açılışlarda oturum korunur. Gösterim kaydetmek ve ofis kayıtlarını görmek için internet bağlantısı gerekir.
4. Uygulamada **Yeni sürüm hazır** uyarısı görünürse, açık formu kaydedip **Güncelle**’ye dokunun.

## 5. Danışmanları ekleyin ve erişimi doğrulayın

1. Supabase’de **Authentication → Users → Add user → Create new user** ile danışmanları tek tek ekleyin. En fazla 10 danışman kullanılır. Adresleri doğrulanmış olarak işaretleyin ve başlangıç şifrelerini ilgili kişilerle güvenli biçimde paylaşın. Yeni hesapların rolü otomatik olarak `danisman` olur.
2. İki deneme danışmanı oluşturun. Danışman A ile giriş yapın, bir deneme portföyü ve müşteri oluşturun. Portföye bir mal sahibi adı yazın. Sonra **Gösterim+** ile müşteriyi o portföye bağlayın. Gösterimin Bugün’de, müşteri detayında ve portföy geçmişinde göründüğünü kontrol edin.
3. Çıkış yapıp danışman B ile giriş yapın. A’nın portföyü listede görünür. Mal sahibi bilgisi, düzenleme düğmesi ve A’nın gösterimi görünmez. A’nın müşterisini müşteri listesinde arayın ve müşterinin detay adresini doğrudan açmayı deneyin. Her iki durumda da müşteri bilgisi görünmemelidir.
4. B ile yeni müşteri eklerken A’nın deneme telefonunu girin. Telefon sahibinin bağlı olduğu danışmanın adını içeren uyarıyı görmelisiniz. Müşteri detayları gizli kalmalıdır.
5. Broker ile giriş yapın. Müşterinin ve gösterimin göründüğünü, portföy detayında mal sahibi bilgisinin açıldığını kontrol edin. Deneme kayıtlarını broker hesabıyla silebilirsiniz.

## 6. KVKK metnini tamamlayın

Müşteri telefonları kişisel veridir. Giriş ekranındaki **KVKK aydınlatma metni** bağlantısı şimdilik bir yer tutucu açar. Ofis kullanıma başlamadan önce broker kendi aydınlatma metnini hazırlayıp `src/main.tsx` dosyasındaki `Disclosure` bileşenine ekletmelidir.

## Bilgisayarda çalıştırma

1. Node.js 22 veya üzerini kurun ve terminalde proje klasörünü açın.
2. `.env.example` dosyasını `.env` adıyla kopyalayın. Supabase proje adresini ve yayınlanabilir anahtarı girin.
3. Sırasıyla `npm ci` ve `npm run dev` çalıştırıp terminalde gösterilen adresi açın.
4. Üretim çıktısı için `npm run build`, kod kontrolü için `npm run lint` çalıştırın. Derlenmiş uygulamayı yerelde görmek için `npm run preview` kullanın.

## Sahibinden ilanlarını aktarma

1. Supabase **SQL Editor** üzerinden [`0002_sahibinden.sql`](supabase/migrations/0002_sahibinden.sql) dosyasını bir kez çalıştırın. Yeni kurulumda önce `0001_init.sql` dosyasını çalıştırın.
2. Bir bilgisayarda Sahibinden **Ofisim → İlanlar → İlan Transferi → Dosya oluşturarak transfer et** ekranını açın. Tüm ilanları seçin, SMS onayını tamamlayın ve hazırlanan ZIP dosyasını indirin.
3. Kolay Tapu Takip'e broker hesabıyla giriş yapın. **Ayarlar → Sahibinden'den İçe Aktar** sayfasında ZIP dosyasını seçip **İçe aktar** düğmesine basın. İşlem tamamlanana kadar sayfayı açık tutun.
4. Özette eklenen, güncellenen ve pasife alınan ilanları kontrol edin. Danışmanı bulunamayan ilanlara bu ekrandan veya ilan detayından danışman atayın.

ZIP dosyası tarayıcıda açılır. Supabase Storage'a her ilanın ilk görseli, en uzun kenarı en fazla 900 piksel olan JPEG kapak olarak yüklenir. Kapakların bağlantıları herkese açık okunabilir. Yalnızca `ilanBilgileri_….json` dosyasıyla da aktarım yapılabilir. Bu seçenekte mevcut kapaklar korunur, yeni ilanlar yer tutucuyla görünür.

Her aktarım ofisin tam ilan listesini temsil eder. Dosyada bulunmayan ilanlar pasif olur. Bu ilanlara **İlanlar → İlan durumu → Pasif** filtresinden ulaşılır. JSON dosyasındaki **İlan no** alanı kaynak kodudur. Gerçek Sahibinden numarası varsa başlıkla eşleşen `sahibinden_danisman_eslesme` kaydından alınır. Bu tabloya broker yetkisiyle başlık, danışman adı ve varsa gerçek ilan numarası eklenebilir.
