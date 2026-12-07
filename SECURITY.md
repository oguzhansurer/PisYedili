# Güvenlik ve erişim

Oyunun özel bağlantısını paylaşmak erişim hakkı vermez. `POST /api/game` her istekte bearer tokenı Supabase Auth `getUser` ile doğrular ve kalıcı üye listesindeki etkin koltuğu kontrol eder. Kullanıcının değiştirebildiği profil metinleri yetki kararına girmez. Yönetici yetkisi sabit birinci koltuğa bağlıdır.

## Özel veriler

- RLS tüm oyun tablolarında etkindir. Tarayıcı rolleri özel oyun durumu, koltuklar, operasyon makbuzları ve maç arşivini doğrudan okuyamaz. Otoriter yazma fonksiyonunu yalnız hizmet rolü çalıştırabilir.
- Üyenin kartları kimliği doğrulanmış snapshot içinde döner. Realtime yayını kişiye özel sayacı taşır. Aktif oyun durumunu içeren tablo yayına eklenmez. Yönetici oda listesinde yalnız oda kodu, durum ve oyuncu sayısını görür.
- Fotoğraflar özel `pis-avatars` kovasında tutulur. Beş etkin üye okuyabilir. Her üye yalnız kendi UUID'sinin altındaki `photo.webp` nesnesini yazabilir. Kova WebP ve 512 KiB ile sınırlıdır. Zaman sınırlı imzalı bir bağlantı oluşturulduysa geçerliliği süre sonuna kadar devam edebilir.
- Etkin maç sırasında askıya alınan hesabın yeni oyun ve Storage istekleri reddedilir. Oturum sırasında önceden görüntülenmiş kartlar ve cihazın belleğine alınmış görseller geriye dönük olarak silinemez.
- Her değişiklik için UUID kullanılır. Oda sürümü eskiyse hamle reddedilir. Gerçek zamanlı sinyalin veya yanıtın kaybolması, tekrarlanan puan veya ceza oluşturmaz. Sunucu dakikada üye başına 120 kabul edilmiş yazma ve aynı arkadaşa aynı oda için 30 saniyelik davet aralığı uygular.
- Sesli görüşme sinyalleri yalnız ilgili masadaki gönderen ve alıcıya bağlanır. Ses kaydı tutulmaz. Hazır mesajlar kısa ömürlüdür. Doğum günü kutlamalarının açılış tarihini sunucu belirler.

## Anahtarlar ve işletim

Tarayıcıda yalnız yayımlanabilir Supabase anahtarı ile VAPID açık anahtarını kullanın. `SUPABASE_SERVICE_ROLE_KEY` ve `VAPID_PRIVATE_KEY` sadece sunucu ortamında tanımlanır. Proje sahibi bu anahtarlarla tüm özel verilere erişebildiğinden üyelerle paylaşmayın. Üye hesaplarının parolaları uygulama tablolarına kaydedilmez.

Yeni hesap kaydını ve anonim girişi oyuna ait Supabase projesinde kapatın. Hizmet anahtarı sızarsa anahtarı proje ayarlarında döndürün, yeni anahtarı sunucu ortamına verin ve yeniden dağıtın. Üye cihazı kaybolursa üyeliği hemen askıya alın, oturumlarını Auth panelinden iptal edin ve tekrar etkinleştirmeden önce parolasını yenileyin.

Geliştirme ve üretim için ayrı Supabase projeleri veya yerel geliştirme yığını kullanın. `tests/support` içindeki hesaplar ve yerel test sunucusu yalnız test kapsamındadır. Dağıtılan API ve PWA test hesabı kabul eden bir yol içermez. Oyun yanıtları `Cache-Control: private, no-store` ile gönderilir ve kişisel veriler genel uygulama kabuğuna eklenmez.

PostgreSQL testleri rol izinlerini, yayımlanan tabloyu ve oda üyeliğini denetler. Gerçek projede ilk maçtan önce Auth ayarları, Realtime yayını, RLS ve iki ayrı üye cihazıyla özel fotoğraf/özel el erişimi yeniden doğrulanmalıdır. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Storage erişim denetimi](https://supabase.com/docs/guides/storage/security/access-control) · [Realtime PostgreSQL değişiklikleri](https://supabase.com/docs/guides/realtime/postgres-changes)
