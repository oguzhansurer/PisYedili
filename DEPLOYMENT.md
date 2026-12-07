# Dağıtım

PİS 7 için ayrı bir Supabase Free kuruluşu ve proje oluştur. Dashboard’daki proje kimliğini kontrol et. Veritabanı şemasını yalnızca bu projeye uygula. Bağlı diğer uygulamaların anahtarlarını veya veritabanlarını kullanma.

1. Auth ayarlarında açık kayıt ve anonim oturum açmayı kapat. Kişisel veritabanı parolası ve servis anahtarını depo dışında sakla.
2. `supabase/migrations` içindeki SQL dosyalarını dosya adı sırasıyla yeni projeye uygula. İlk dosya beş üyelik yuvasını oluşturur. Önceden tanımlanan Auth kullanıcılarını yuvalara bağla. [Veritabanı](DATABASE.md)
3. `.env.example` içindeki oyun ayarlarını tanımla. `VITE_SUPABASE_URL` ve `SUPABASE_URL` **aynı** oyunun URL'sini göstermeli. Tarayıcıya yalnızca publishable anahtarı ve VAPID açık anahtarı verilir. Service-role ve VAPID özel anahtarı yalnızca sunucu ortamında bulunur.
4. Web Push kullanılacaksa `npx web-push generate-vapid-keys` ile yerelde anahtar üret. Çifti hizmetin gizli ayarlarında sakla ve `VAPID_SUBJECT` için yöneticiye ait geçerli bir `mailto:` URI kullan.
5. Vercel Hobby üzerinde ayrı bir Vite projesi seç ve PisYedili deposunun `main` dalını bağla. Build komutu `npm run build`, çıktı `dist`, kök dizin depo köküdür. Ücretsiz vercel.app adresini kullan. Üretim ortam değişkenlerini bu projeye gir ve yeniden derle. Preview dağıtımlarına üretim service-role anahtarı verme.
6. HTTPS üzerinden oturumsuz giriş ekranını, iki yetkili ayrı oturumu, odada eş zamanlamayı, çıkışı, manifesti ve Service Worker’ı denetle. Davet bağlantısı için `/?oda=123456` biçimi kullanılır.

Yerel entegrasyon testleri ayrı bir geçici PostgreSQL süreci ve test kimlikleri kullanır. Üretim sunucusuna test Auth servisini bağlama. Servis bağlantısı ve izinler doğrulanana kadar bir yayın adresi oyunculara dağıtılmamalıdır.

