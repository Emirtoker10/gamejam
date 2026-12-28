# Mimari

```mermaid
flowchart LR
  T[Tarayıcı] -->|HTTPS| C[Caddy]
  C --> W[Next.js web]
  O[Yalıtılmış oyun çerçevesi] -->|/play| C
  W --> K[Komut hattı]
  W --> S[Sorgular]
  K --> P[(PostgreSQL)]
  S --> P
  K --> F[(Dosya deposu)]
  I[İşleyici] --> P
  I --> F
  I --> M[SMTP]
  I --> G[GitHub API]
```

Tek kod tabanı, iki süreç: siteyi sunan web ve arka plandaki işleyici. İş kuralları ekranlardan bağımsız modüllerdedir (`src/modules`).

| Katman | Yer | Sorumluluk |
|---|---|---|
| Sunum | `src/app`, `src/components` | Sayfalar sunucuda çizilir, tarayıcıya yalnızca etkileşimli parçalar gider |
| Komutlar | `src/modules/*/commands.ts` | Bütün yazma işlemleri |
| Sorgular | `src/modules/*/queries.ts` | Okuma; yetkiye göre alan seçimi |
| Kurallar | `src/modules/*/rules.ts` | Yan etkisiz hesaplar: puan, devam, kura, sıralama |
| Altyapı | `src/lib` | Oturum, yetki, dosya, e-posta, hız sınırı |

## Komut hattı

Her yazma işlemi `POST /api/v1/<modül>/<işlem>` ile gelir ve aynı yoldan geçer:

```mermaid
flowchart LR
  A[Köken denetimi] --> B[Hız sınırı] --> C[Doğrulama] --> D[Transaction başlar] --> E[Kayıttan etkinliği çöz] --> F[Yetki] --> G[Arşiv kilidi] --> H[İş kuralı] --> J[Olay kaydı] --> L[Onay]
```

Erişim kuralını yazmayan komut derlenmez. Etkinlik kimliği istemciden değil kayıttan bulunduğu için başka etkinliğin verisine kimlik değiştirerek ulaşılamaz.

## Önemli kararlar

- **E-posta ve dış servisler işlemi bozamaz.** İleti, iş kaydıyla aynı transaction içinde kuyruğa girer. Gönderim başarısız olursa kabul kaydı durur, ileti yeniden denenir.
- **Kontenjan ve oy yarışları veritabanı kilidiyle çözülür.** Son yer için iki eş zamanlı kabulde yalnızca biri geçer.
- **Yarışma teması ayrı tablodadır** ve tek bir işlevden okunur; açıklanma saati gelmeden hiçbir sorguya, bildirime ya da kayda girmez.
- **Arşiv iki katmanda kilitlidir**: komut hattında ve veritabanı tetikleyicisinde. Arşivlenen etkinliğin sayıları anlık görüntü olarak saklanır.
- **Tema etkinliğe kopyalanır.** Yeni etkinlikte yapılan değişiklik eskisini etkilemez.
- **HTML5 oyunları opak kökende çalışır.** Çerçevede ve yanıt başlığında `sandbox` vardır, `allow-same-origin` yoktur. Üretimde ayrıca ayrı alan adı kullanılır.
- **Takım karakteri yeniden üretilebilir.** Karakter, girdilerden türetilen tohumla çizilir; resim dosyası saklanmaz.

## Teknoloji gerekçeleri

| Seçim | Neden | Elenen |
|---|---|---|
| Next.js ve React | Sunucuda çizim, az istemci kodu, tek dağıtım | Ayrı SPA ve API: iki dağıtım, çift doğrulama |
| TypeScript, Zod | Aynı şema hem tipi hem çalışma anı doğrulamasını verir | Elle doğrulama |
| PostgreSQL | Satır kilidi, kısmi benzersiz dizin, tetikleyici, JSONB | MySQL: kısmi dizin yok. MongoDB: ilişkisel veri |
| Drizzle | SQL'e yakın, tipli, düz SQL migrasyonları | Prisma: kilit ve karmaşık sorguda ham SQL'e düşüyor |
| Kuyruk olarak PostgreSQL | `SKIP LOCKED` bu ölçekte yeterli, ek servis yok | Redis ve BullMQ |
| Argon2id | Güncel OWASP önerisi | bcrypt |
| Elle yazılmış CSS | Özgün görünüm, küçük boyut, etkinlik temaları CSS değişkeni | Hazır bileşen kitaplığı |
| Vitest, Playwright, axe | Hızlı birim testi, gerçek tarayıcı, otomatik erişilebilirlik | |

## Önbellek

Yayımlanmış etkinlik verisi ve panolar süreç belleğinde kısa süre tutulur; aynı anda gelen istekler tek sorguyu paylaşır. Komut bitince ilgili etkinliğin önbelleği düşer. Genel görseller tarayıcıda, özel dosyalar yalnızca kullanıcının kendi önbelleğinde kalır.

## Barındırma seçimi

Uygulama iki düzende çalışır; iş kodu aynıdır, fark `src/lib/blob.ts` ve `src/lib/background.ts` içinde kalır.

| | Kendi sunucusu (Docker) | Vercel ve Neon |
|---|---|---|
| Dosya içeriği | Kalıcı disk | `file_blobs` tablosu, 512 KB'lık parçalar |
| Arka plan işleri | Ayrı işleyici süreci | İsteğin ardından (`after`), ayrıca günlük zamanlayıcı |
| Büyük yükleme | 100 MB | 19 MB |

Ayrı bir dosya servisi yerine veritabanı seçildi: tek hizmet yeter, dosya ile kaydı aynı transaction'da yazılır ve özel dosyaların genel adresi hiç olmaz. Bedeli, veritabanı kotasını kullanmasıdır. Birden çok süreç zamanlanmış işleri aynı anda yürütmesin diye veritabanında 30 saniyelik kilit alınır.
