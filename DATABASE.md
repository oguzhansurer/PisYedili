# Veritabanı

Oyun için ayrılan Supabase projesinde `supabase/migrations` altındaki SQL dosyaları zaman damgası sırasıyla uygulanır. Şema PostgreSQL, Supabase Auth, Storage ve Realtime gerektirir. Her kurulum beş boş Auth bağlantısıyla başlar. Gerçek hesapları aşağıdaki adımlarla bağlayın.

## Beş üyeyi tanımlama

1. Oyuna ait projenin Authentication ayarlarında yeni kullanıcı kaydını ve anonim oturumları kapatın. E-posta ve parola ile giriş açık olmalı. Yerel CLI yapılandırması bu değerleri içerir. Hosted ayarları ayrıca kontrol edin.
2. Authentication → Users üzerinde yöneticinin erişimiyle beş ayrı e-posta için hesap oluşturun. Her üyeye benzersiz güçlü bir parola tanımlayın ve kimlik bilgilerini özel olarak teslim edin. Hesabı açmaya yetkili kişinin e-posta adresini teyit edin.
3. Proje kökündeki, Git dışında tutulan `.env.local` dosyasına `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` ekleyin. Auth panelindeki ilgili UUID ile doğrulanmış adresi kullanarak komutu her koltuk için çalıştırın.

```powershell
node --env-file=.env.local server/bind-member.mjs 1 <Auth-UUID> <doğrulanmış-e-posta>
```

| Koltuk | Üye | Yetki |
| --- | --- | --- |
| 1 | Ogi Su (Oğuzhan) | Kulüp yöneticisi |
| 2 | HPR (Beyza) | Üye |
| 3 | Reçel (Deniz) | Üye |
| 4 | Fıstık Tanesi (Menşure) | Üye |
| 5 | Şilla (Dilan) | Üye |

Komut hesabın Auth UUID ve e-posta eşleşmesini denetler. Yalnız boş koltuğu bağlar. Aynı üyeye aynı komut yeniden çalıştırılabilir. Her kullanıcı tek koltuğa bağlanabilir. Ürün API'si bu bağlantıyı yazamaz. Erişimi kaldırmak için yönetici panelinde üyeliği askıya alın. Maç sürüyorsa veritabanı özel elleri saklayarak oyunu duraklatır. Üye geri açıldığında masa sahibi devam edebilir.

## Şema

| Tablo | İçerik ve erişim |
| --- | --- |
| `pis_members` | İzin listesi, profil, takma ad, doğum tarihi ve özel fotoğraf yolu. Beş koltuk, tek yönetici. |
| `pis_rooms`, `pis_seats` | Benzersiz altı haneli kod, sürüm, otoriter JSONB oyun durumu ve üye başına tek aktif koltuk. |
| `pis_rule_sets` | Üye başına 20 kayıtlı profil ve yönetici tarafından seçilebilen kulüp varsayılanı. |
| `pis_operations` | Üye/işlem UUID birleşik anahtarı, istek özeti ve tarih. Kartlar ve hamle metni içermez. |
| `pis_matches` | Maç kimliği, zamanlar, oyuncular, kazananlar, puanlar, ayrıntılı el sonuçları ve oyuncu bazlı özetler. |
| `pis_signals` | Kişi başına değişiklik sayacı. Realtime ile gönderilir. |
| `pis_notices`, `pis_push`, `pis_push_claims` | Davetler, kişisel abonelikler ve aynı davete ikinci push gönderimini önleyen kayıtlar. |
| `pis_voice`, `pis_bubbles`, `pis_phrases` | Odaya ait geçici WebRTC sinyalleri ve hazır konuşmalar. |
| `pis_birthdays` | Alıcısı ve açılış tarihi olan kişisel kutlamalar. |

Kart örnekleri, el/deste sırası, pas ve çekme borçları, başlangıç kartları, oyun sonu zincirleri, yedili serileri ve deste yenilemeleri motorun tek durum ağacında taşınır. Bütün kart hareketleri tek sürüme ait olduğundan yarım kalan bir işlem elleri veya ceza sayaçlarını ayırmaz. Tamamlanan ellerin sonuçları aynı maçın `detail.history` alanına arşivlenir. Animasyon ve cihaz tercihleri tarayıcıda tutulur. Maç geçmişini otomatik silen bir görev yoktur.

## Yazma ve yeniden bağlanma

Sunucu Supabase Auth ile kullanıcıyı doğrular, hamleyi hesaplar ve `pis_commit` RPC'sine verir. Beş oyunculuk kulüpte kısa bir işlem kilidi oda ve koltuk değiştiren yazmaları sıralar. RPC üyeliği ve oda sürümünü kilit altında yeniden kontrol eder. Maç sonu arşivi, puanlar, sinyaller ve işlem makbuzu birlikte commit edilir. Aynı UUID ve içerikle tekrarlanan istek son kişisel görünümü getirir. Farklı içerikle kullanılan UUID reddedilir.

İstemci Realtime sayacı değiştiğinde veya bağlantı geri geldiğinde snapshot ister. Sunucu yalnız istekte bulunanın elini serileştirir. Tarayıcıyı kapatmak koltuğu ve maçı korur. Etkin maçtan açıkça ayrılmak tamamlanmamış maçı sonlandırır ve kalan üyeleri bekleme odasına alır. Oda sahibi ayrıldıysa yönetim kalan ilk üyeye geçer.

## Sıralama

`pis_rankings` geçmiş maçlardan seçilen dönemin sonuçlarını hesaplar. `week` pazartesi 00.00'da, `month` ayın birinde Europe/Nicosia yerel saatinde başlar. Geçmiş dönem için ISO tarih verilebilir. Sıralama galibiyet, kazanma oranı, ardından el başına düşük ceza puanını kullanır. Eşit kalanlar aynı sırayı paylaşır. En düşük toplam maç puanını paylaşan üyeler birlikte galip sayılır. Oynamamış üyeler sona yerleşir. Rakip özetlerinde gerçekten çekilen kartlar, eksik kartların oluşturduğu paslar ve oyun sonu zincirleri ayrı hesaplanır.

## Yerel doğrulama

`npm test` kapsamında PGlite aynı migration dosyalarını geçici PostgreSQL üzerinde çalıştırır. Testler beş ayrı üye kimliğini, yetkisiz altıncı hesabı, gizli elleri, SQL izinlerini, çifte hamleyi, askıya almayı ve tekil skoru sınar. Auth ve Storage platform tabloları testte asgari karşılıklarıyla sağlanır. Tam Supabase yığını için Docker çalışan bir bilgisayarda proje kökünde `npx supabase start` kullanılabilir.
