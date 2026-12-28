# Test raporu

28 Aralık 2026, sürüm 1.2.0. Windows 11, Node.js 22, PostgreSQL (gömülü), Google Chrome.

| Takım | Komut | Sonuç |
|---|---|---|
| Birim (iş kuralları, oyun çözücüsü, dışa aktarma) | `npm run test:unit` | 42 geçti |
| Entegrasyon (gerçek PostgreSQL) | `npm run test:integration` | 156 geçti; `STORAGE_DRIVER=db` ile 156 geçti |
| Uçtan uca (üretim derlemesi, gerçek tarayıcı) | `npm run test:e2e` | 27 geçti; Vercel koşullarında (`E2E_VERCEL=1`) 27 geçti |
| Tip denetimi | `npm run typecheck` | temiz |
| Üretim bağımlılıkları | `npm run audit:deps` | 0 bilinen açık |
| Başarım | `npm run test:perf` | geçti, [ayrıntı](raporlar/basarim.md) |

Makine okunur çıktılar her koşuda `test-results/vitest.xml` ve `test-results/e2e.xml`, tarayıcı raporu `playwright-report/` klasörüne yazılır. CI bunları yapıt olarak saklar.

Entegrasyon testlerinde her dosya kendi veritabanını şablondan kurar. İşlemler HTTP katmanıyla aynı komut hattından geçer. Uçtan uca testler ayrı bir veritabanında, baştan kurulan örnek veriyle koşar.

## Kritik kabul testleri

| No | Senaryo | Dosya |
|---|---|---|
| 01 | Mükerrer başvuru engellenir, eş zamanlı olsa da | acceptance-applications |
| 02 | Son kontenjana iki eş zamanlı kabul kotayı aşmaz | acceptance-applications |
| 03 | Önceki yılın reddi tanınır, öncelik verir | acceptance-applications |
| 04 | E-posta hatasında kabul kaydı korunur, ileti yeniden gönderilir | acceptance-applications |
| 05 | Etkinleştirme bağlantısı bir kez kullanılır | acceptance-applications |
| 06 | Başkasının transkripti okunamaz | acceptance-access, E2E başvuru |
| 07 | Başka etkinliğin organizatörü kayıtlara dokunamaz | acceptance-access |
| 08 | Süresi dolmuş ve sahte QR reddedilir | acceptance-access, E2E hesap |
| 09 | Mükerrer yoklama reddedilir, değişiklik geçmişi tutulur | acceptance-access |
| 10 | Yetersiz tasarımcıyla takım kurulmaz | acceptance-access |
| 11 | Yarışma teması erken okunamaz | acceptance-access |
| 12 | Ayrılan üyenin yetkisi hemen biter | acceptance-access |
| 13 | Süre sonrası teslim engellenir, gerekçeli uzatma çalışır | acceptance-access |
| 14 | Jüri başkasının puanını değiştiremez | acceptance-results |
| 15 | Hatalı ağırlık ve aralık dışı puan reddedilir | acceptance-results |
| 16, 17, 18 | Onaylı hakediş tarifeden etkilenmez, düzeltme denetlenir, başkasının ücreti okunamaz | acceptance-results |
| 19 | Zararlı ve izinsiz dosyalar reddedilir | acceptance-results |
| 20 | Yeni tema eskiyi etkilemez, arşiv kilitlidir | acceptance-results, E2E yönetim |
| 21 | GitHub kesintisinde başvuru sürer | acceptance-results |
| 22 | İptal edilen belge geçersizdir | acceptance-results |
| 23 | Zararlı HTML5 oyunu oturuma ulaşamaz | E2E oyun |
| 24 | Eş zamanlı oylar tutarlıdır | acceptance-results |

Yetki matrisi ayrıca `authorization` dosyasında 112 testle taranır.

## Kapsam

Kabul senaryolarının dışındaki işlemler `operations` dosyasında tek tek çalıştırılır. `sezon` adlı uçtan uca test bir etkinliği açılıştan arşive kadar ekranlardaki düğmelerle yürütür. Bu testte yalnızca takvim ilerletilir ve başvuru dosyası doğrudan gönderilir; başvuru formunun kendisi `basvuru` testindedir. Bütün ekran formlarının alanları `scripts/dev-tools/gez.ts` ile sunucu şemalarına karşı denetlenir.

## Erişilebilirlik ve telefon

axe ile WCAG 2.1 AA denetimi: genel, katılımcı ve yönetim ekranlarından 25 sayfa, açık ve koyu temada, ihlal yok. 360 piksel genişlikte 43 sayfada yatay taşma yok. Klavye odağı ve "İçeriğe geç" bağlantısı sınanır. Otomatik denetim ekran okuyucuyla elle denemenin yerini tutmaz.

## Testlerin yakaladığı kusurlar

| Kusur | Düzeltme |
|---|---|
| Alt sorgudaki sütun adı belirsiz kalıyor, bazı sayılar sessizce yanlış çıkabiliyordu | Dış sütunlar her zaman tablo adıyla yazılır (`ref`) |
| Kopyalanan etkinliğe ödüller gelmiyordu | Ödül tanımları ölçütleriyle birlikte kopyalanır |
| Bulunamayan sayfa 200 dönüyordu | Genel sayfalar akışa alınmaz, gerçek 404 döner |
| Süzgeçli başvuru listesi 5.000 kayıtta 391 ms sürüyordu | Sorgu planı sabitlendi, 34 ms |
| Excel kitaplığının bağımlılıklarında bilinen açık vardı | Kitaplık kaldırıldı, yerine küçük bir yazıcı yazıldı |
