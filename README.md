# PİS 7 — Dostluk Bozan

Beş arkadaş için Türkçe, sunucu otoriteli Pis Yedili. İki ile beş üye altı haneli oda koduyla aynı masada buluşabilir. Oyuncular kendi ellerini görür, masa diğer oyuncuların kart sayılarını gösterir.

## Windows’ta çalıştırma

Güncel Node.js LTS ve npm yüklü bir terminalde proje klasörünü aç.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Vite’ın terminalde gösterdiği yerel adresi aç. Üye girişi ve masalar için PİS 7’ye ait Supabase bağlantısını ve sunucu ortam değişkenlerini tanımla. Yeni projeye iki migration’ı sırayla uygula ve beş Auth hesabını üye yuvalarına bağla. Ayrıntılar [Dağıtım](DEPLOYMENT.md) ve [Veritabanı](DATABASE.md) belgelerinde.

```powershell
npm test
npm run build
npx playwright install webkit chromium
npm run test:e2e
```

Üretim derlemesi uygulama kabuğunu, ikonları ve çevrim dışı açılış için sürümlü Service Worker dosyasını üretir. `npm run preview` derlenen statik kabuğu gösterir. Yerel oyun API’si için `npm run dev` kullan.

## Oyun

Standart iki deste ve iki Joker ile her elde 106 kart bulunur. Her oyuncu yedi kart alır. Yedili serisinin her halkası üç kart ekler. Normal oyunda deste tükenince eksik ceza kartları oyuncunun sonraki sıralarına pas olarak yazılır. El sonunda HÖH!! deste yenilemesi ve zincirleme cezalar farklı kurallarla işlenir. Joker 500 puandır. [Kural kitabı](GAME_RULES.md)

## Proje belgeleri

- [Mimari](ARCHITECTURE.md), [tasarım sistemi](DESIGN_SYSTEM.md) ve [veritabanı](DATABASE.md)
- [Güvenlik](SECURITY.md), [testler](TESTING.md) ve [geliştirme durumu](DEVELOPMENT_STATUS.md)
- [iPhone kurulumu](INSTALLATION_IPHONE.md), [dağıtım](DEPLOYMENT.md) ve [ücretsiz kotalar](COSTS.md)
- [Sürüm geçmişi](CHANGELOG.md)

