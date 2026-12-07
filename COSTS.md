# Maliyet ve ücretsiz sınırlar

Proje bütçesi **0 TL**. Bu kaynak kod ödeme yöntemi tanımlamaz, plan yükseltmez ve ücretli TURN sunucusu kiralamaz. Yerel derleme ve testler için ücretli bir hizmet gerekmez.

| Hizmet | Kullanılan özellik | Ücretsiz plan sınırı |
| --- | --- | --- |
| Supabase Free | Auth, PostgreSQL, Storage, Realtime | Proje başına 500 MB veritabanı, 1 GB dosya saklama, ayda 50.000 aktif kullanıcı, 5 GB çıkış, 2 milyon Realtime mesajı ve 200 eş zamanlı bağlantı. Bir haftalık hareketsizlikte proje duraklatılabilir. |
| Vercel Hobby | Statik PWA, HTTPS ve Node işlevleri | Aylık 100 GB hızlı veri aktarımı, 1 milyon işlev çağrısı ve 4 CPU saati. Hobi amaçlı kullanım. Limit aşımında ilgili özellik durabilir. |
| GitHub | Kaynak kontrolü | Proje Actions veya ücretli barındırılan derleyici kullanmaz. |
| WebRTC ve Web Push | Doğrudan ses; tarayıcının bildirim hizmeti | Ses eşler arasında akar. STUN adres keşfi içindir. Ücretli TURN aktarımı veya LiveKit hesabı kullanılmaz. VAPID anahtarları yerelde üretilir. |

7 Aralık 2026 tarihinde kontrol edilen kaynaklar: [Supabase Free](https://supabase.com/pricing), [Supabase kullanım kotaları](https://supabase.com/docs/guides/platform/billing-on-supabase), [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Cloudflare STUN adresi ve TURN koşulları](https://developers.cloudflare.com/realtime/turn/).

Kuruluş kotaları aynı kuruluş içindeki projeler arasında paylaşılabilir. PİS 7 için ayrı kuruluş ve ayrı proje kullan. Free kapsamında aktif proje sayısı hesap düzeyinde de sınırlanır. Kota dolarsa ilgili özelliği beklemeye al. Aktif maçı sürdürmek için ücretli plana geçme.

