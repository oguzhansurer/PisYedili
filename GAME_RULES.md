# Pis 7 — Dostluk Bozan kuralları

## Dağıtım ve masa

İki ila beş üye oynar. Her el iki standart 52 kartlık deste ve toplam iki Joker ile başlar. Aynı değerdeki fiziksel kartların ayrı kimlikleri vardır. Sunucu 106 kartı Web Crypto ile karıştırır ve herkese sırayla yedişer kart dağıtır. İlk elde oturma sırasındaki ilk üye başlar. Sonraki her elde başlangıç hakkı bir koltuk ilerler. Normal sırada her oyuncudan sonra sağındaki komşusu oynar. 10 ile yön tersine dönünce sıra soldaki komşuya geçer.

Açılış kartı kalan kartlar arasında 2, 3, 4, 5, 6, 8, 9, Q veya K değerinden seçilir. Açılış sırasında kart etkisi tetiklenmez. Oyuncu yalnız kendi elini, rakiplerin kart sayılarını, açık kartı ve kapalı destenin sayısını görebilir.

## Hamleler

Oyuncu açık kartla aynı değerde veya aktif türde bir kart oynar. Normal sırası geldiğinde elinde oynanabilir kart yoksa sunucu desteden otomatik olarak bir kart verir. Çekilen kart uygunsa sıra oyuncuda kalır ve kartı kendisi oynar. Kart uygun değilse sıra sıradaki oyuncuya geçer. Deste zaten boşsa oyuncu pas geçer. Masada aktif bir seri varsa oyuncu aynı değeri oynayabilir veya cezayı kabul edebilir. Ek hamle hakkından pas ile vazgeçebilir.

| Kart | Oynandığında | Elde puanı | Bitiş |
| --- | --- | ---: | ---: |
| 7 | Aynı değerden seri açar. Her yedili çekme borcuna 3 ekler. | 7 | Seri uzunluğu × 3 |
| 10 | Yönü tersine çevirir. İki kişide diğer oyuncu oynar. | 10 | ×1 |
| J | Oyuncu dört türden birini seçer. Son kart olarak oynandığında tür seçimi atlanır. | 10 | ×1 |
| A | Sıradaki oyuncu 1 çeker ve ilk sırasını kaybeder. Ası atan oyuncuya aynı türden isteğe bağlı ek hamle verir. | 11 | ×1 |
| Joker | Sıradaki oyuncu 10 çeker ve çekiş sırasını geçirir. | 500 | ×10 |
| 2, 3, 4, 5, 6, 8, 9 | Normal karttır. | Kart değeri | ×1 |
| Q, K | Normal karttır. | 10 | ×1 |

Vale için kart ve tür seçimi tek bir sunucu hamlesidir. Tür seçimi beklerken başka oyuncuya geçilmez. As sonrasında aynı türden oynanabilecek kart kalmadıysa sıra otomatik ilerler. Ek hamlede atılan kartın bütün etkileri uygulanır. Örneğin Ası izleyen 10 yönü değiştirir. Asın hedefi değişmez ve o oyuncunun sıradaki kişisel turu geçtiğinde Asın atlama borcu kapanır.

Yedili serisi tahsil edilene veya el bitene kadar sürer. Serinin 1–8 kartı sırasıyla 3, 6, 9, 12, 15, 18, 21 ve 24 kart çektirir. Aynı sayılar serideki son yediliyle bitişin çarpanlarıdır. Aktif seri uzunluğu, borç ve kişisel paslar sunucu kaydından yeniden yüklenir.

## Normal oyunda deste boşalırsa

Birikmiş cezanın destede bulunan kısmı çekilir. Eksik her kart bir gelecek kişisel turu atlatır. Altı kartlık cezaya karşı iki kart kaldıysa oyuncu iki kart çeker ve dört pas borçlanır. Borçlar toplanır. Çekişin çözüldüğü tur ayrıca eksik kart pası tüketmez. Asın veya Jokerin çekiş turunu atlatması ayrı izlenir. Oyuncuların kart çektirme istatistikleri gerçek çekilen miktarı ve eksik kartları ayrı kaydeder. Seride önceki yedililerin üçer kartı oynanma sırasına göre karşılanır.

Normal oyunda deste boş kalır. Açık destenin veya eldeki kartların hiçbirini oyun alanından kaldırmadan herkes eldeki kartlarla devam eder. Deste boşken her oyuncu hamlesiz pas geçerse durum **kilitli masa** olur. Bu durumda kazanan, el cezası ve puan yazılmaz. Grubun kilitlenme çözümü henüz kesinleşmedi. Otomatik deste yenileme veya kura uygulanmaz.

## El sonu ve HÖH!!

Son kart atıldığında kazanan, bitiş kartı, seri ve çarpan kaydedilir. Varsayılan profilde bitiş kartının normal çekme etkisi uygulanmaz. Sıradaki rakipten başlayarak mevcut yön izlenir. Her rakibin elindeki her 7 üç, her As bir ve her Joker on kartlık çekme borcu oluşturur.

Her çekilen kart ele eklenir ve bir borcu kapatır. Zincir açıkken çekilen özel kart kendi borcunu bir kez ekler. Aynı fiziksel kart bu elde ikinci bir ceza üretemez. Zincir kapalıyken başlangıç elindeki borçlar yine çekilir. Yeni çekilen Joker her iki durumda da 500 puandır.

Borç sürerken deste boşalırsa **HÖH!!** olayı kayda girer. Sunucu önce bitiş kartını masada bırakıp kullanılabilir açık kartları karıştırır. Kullanılabilir açık kart kalmadığında yeni kimliklere sahip 106 kartlık bağımsız paket oluşturur. Oyuncuların elleri, borçlar ve çekilen kartlar korunur. Her yenilemenin kaynağı ve kart sayısı arşive girer. El sonu borçları kart çekilerek kapanır.

Sunucu her adımda en fazla 64 ceza kartı işler. Tamamlanmamış hesaplama sonraki adımda aynı borç, sıra ve desteyle sürer. Bütün oyuncuların borcu kapandıktan sonra nihai puanlar bir kez yazılır. Kazanan sıfır puan alır. Rakip için nihai ceza **(başlangıç el puanı + çekilen kartların puanı) × bitiş çarpanı** olur.

### İki yediliyle 450 puan

Rakibin As, 7 ve 5 ile başlangıç puanı 23'tür. Dört kartlık borçtan 3, K, 7 ve 9 gelir. Yeni yedilinin borcundan 2, As ve 6 gelir. Yeni As bir 4 çektirir. Sekiz kartın toplamı 52 puan, güncellenmiş el 75 puan ve iki yedilinin çarpanı 6'dır. Nihai ceza **450 puan** olur.

## Oda profili

Varsayılan profil **Orijinal Dostluk Bozan Kuralları** adını taşır. Profiller maç başlamadan düzenlenir. Her maç başlarken kuralların bir kopyasını alır. Oyuncu sayısı, dağıtılan yedi kart, 106 kartlık paket, iki Joker, eksik kart başına pas ve normal oyun ile el sonundaki deste davranışı sabittir.

Her kart değeri için çekme miktarı, ek sıra atlama sayısı, yön değiştirme, tür seçme, ek hamle ve ek hamlede aynı tür zorunluluğu ayarlanabilir. Seri, borç biriktirme, ceza çekişinde sıra sonu, puan, bitiş çarpanı, seri bitiş katsayısı, elde kalma cezası ve kartın zincire katılımı da düzenlenebilir. Seri geçişi için çekme miktarı sıfırdan büyük olmalıdır. Birikim kapalıysa yeni seri kartının borcu uygulanır. Seri bitiş katsayısı sıfırsa kartın sabit bitiş çarpanı geçerlidir.

Birden fazla özellik tanımlandığında kart oynanır, tür güncellenir, seri hesaplanır ve yön etkisi uygulanır. Yeni yöndeki hedefe çekme ve atlama etkileri atanır. Ardından ek hamle işlenir. Aktif seri devam ediyorsa ek hamlede de aynı seri değeri gerekir. Bitişte ek hamle yapılmaz. İsteğe bağlı bitiş etkisi açılırsa bitiş kartının yönü ve normal çekme borcu el sonu sırasına uygulanır.

Tüm zincir açıkken tam 106 kartlık yeni bir paketin üretebileceği toplam yeni çekme borcu 106'dan küçük olmalıdır. Böylece en kötü dizilimde bile her tam paket toplam borcu azaltır. Geçersiz profil oyuna alınmaz.

## Masanın seçebileceği davranışlar

- **Vale ve Joker eşleştirmesi.** Varsayılan Vale ve Joker, aktif bir seri veya aynı tür şartlı ek hamle dışında her karta atılabilir. Varsayılan Jokerin üzerine herhangi bir kart atılabilir. Kısıtlı Vale fiziksel tür veya değerle eşleşir. Kısıtlı Joker yalnız 7, 10, As, Vale veya Joker üzerine atılır. Seçim etkisi olmayan Joker aktif türü korur.
- **Son kart.** Bildirim varsayılan olarak açıktır. Elinde iki kart bulunan oyuncu kendi sırası geldiğinde “Son kart” deyip bir kart oynar. Bildirimsiz bir karta düşerse varsayılan ceza sıfırdır. Oda eksik bildirim için çekilecek kart sayısı seçebilir veya bildirimi kapatabilir.
- **Süre.** Varsayılan sınır yoktur. Süre ayarlı masada sona eren tur, sunucu saatine göre çözülür. Bekleyen seri borcu tahsil edilir. Diğer durumlarda sıra geçer. Süre aşımı eylemi kart seçmez.
- **Maç sonu.** Varsayılan bir eldir. El sınırı, puan sınırı veya her ikisi etkin olabilir. İki sınır etkinse ilk ulaşılan sınır maçı kapatır. Yalnız puanla oynanacaksa el sınırı sıfıra ayarlanır. Tek elli oyunu ilk bitiren kazanır. Birden çok elde en düşük toplam cezaya sahip üyeler kazanır. En düşük puan eşitse birincilik paylaşılır.
- **Açılış ve Joker.** Açılış kartının etkisiz kalması ve Jokerin hedefinin çekiş turunu geçmesi grubun ilk canlı oyununda teyit edilecek ev kurallarıdır. Jokerin çekiş turu davranışı profilden değiştirilebilir.

