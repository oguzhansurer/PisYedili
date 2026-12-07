# Mimari

Tarayıcı React uygulamasını çalıştırır. Supabase Auth oturumu açık üye, elindeki bir kartın kimliği gibi hamle niyetini HTTPS üzerinden `/api/game` işlevine yollar. Sunucu erişim anahtarını doğrulatır, etkin üyeliği okur ve güvenilir PostgreSQL kaydından mevcut durumu alır. `game/engine.ts` bir sonraki durumu ve oyuncunun görebileceği görünümü ayrı üretir.

Kısa veritabanı işlemi oda sürümünü karşılaştırır, işlem anahtarını kaydeder ve yeni durumu atomik olarak yazar. Aynı anahtarla tekrar gönderilen aynı istek ikinci bir ceza veya puan üretmez. Tam deste sırası ve devam eden elin rakip kartları sunucu sınırları içinde kalır. Realtime bildirimi istemciye durumun değiştiğini söyler. İstemci bunun üzerine kendi yetkili görünümünü alır.

Ön yüz Vite ile derlenir. Yerel geliştirmede Vite, Vercel işlevleriyle aynı HTTP işleyicilerini çağırır. Üretimde iki Node işlevi oyun ve bildirim aboneliklerini yönetir. Statik Service Worker yalnızca derlemede listelenmiş kabuk dosyalarını saklar.

Sesli görüşmede her açık mikrofon en fazla dört gerçek eşle WebRTC ses bağlantısı kurar. SDP sinyalleri oda üyeliği ve alıcı kimliğiyle sınırlanmış PostgreSQL satırları üzerinden taşınır. Ses akışı kaydedilmez. Doğrudan bağlantıya izin vermeyen ağlarda oyun devam eder. Hazır mesajlar özel oda yayınıyla, doğum günü mesajları sunucunun hesapladığı açılış tarihiyle korunur.

