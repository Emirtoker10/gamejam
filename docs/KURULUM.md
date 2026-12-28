# Kurulum ve yayına alma

## Geliştirme

`npm install` ve `npm run dev` yeterlidir. Gömülü PostgreSQL verisi `~/.ilmek/pgdata` klasöründe, yüklenen dosyalar `.data/storage` içinde durur. Kendi sunucunuzu kullanmak için `.env` içindeki `DATABASE_URL` değerini değiştirin.

## Ortam değişkenleri

Açıklamalı liste [.env.example](../.env.example) dosyasındadır. Uygulama eksik ya da zayıf ayarla açılmaz.

| Değişken | Üretimde |
|---|---|
| `APP_ENV` | `production` |
| `APP_URL` | `https://` ile başlamalı |
| `APP_SECRET` | En az 32 karakter, rastgele. Değişirse bekleyen e-posta bağlantıları ve oyun biletleri geçersiz olur |
| `DATABASE_URL` | PostgreSQL 15 ve üstü |
| `STUDENT_EMAIL_DOMAINS` | `baun.edu.tr,ogr.balikesir.edu.tr,balikesir.edu.tr`; ilki formda örnek gösterilir. Demo alanı `ogr.ilmek.test` çıkarılmalı |
| `SMTP_URL`, `MAIL_FROM` | E-posta gönderimi. Boşsa iletiler yalnızca dosyaya yazılır |
| `GAMES_ORIGIN` | HTML5 oyunları için ayrı alan adı. Önerilir |
| `GITHUB_TOKEN` | İsteğe bağlı. Herkese açık profil sorgularının sınırını yükseltir |
| `CLAMAV_HOST` | İsteğe bağlı virüs taraması. Tanımlıysa tarayıcı yanıt vermeden dosya kabul edilmez |
| `TRUST_PROXY` | Ters vekil arkasında `1` |

## Docker ile yayına alma

Gerekenler: Docker kurulu bir sunucu ve ona yönlenen iki alan adı (site ve oyunlar). HTTPS sertifikasını Caddy kendisi alır.

1. Sunucuda `.env` dosyası: `POSTGRES_PASSWORD`, `SITE`, `GAMES_SITE`.
2. `.env.production` dosyası:

   ```
   APP_ENV=production
   APP_URL=https://ilmek.example.edu.tr
   GAMES_ORIGIN=https://oyun.example.edu.tr
   DATABASE_URL=postgres://ilmek:PAROLA@db:5432/ilmek
   APP_SECRET=...
   BACKUP_KEY=...
   STUDENT_EMAIL_DOMAINS=baun.edu.tr,ogr.balikesir.edu.tr,balikesir.edu.tr
   SMTP_URL=smtps://kullanici:parola@smtp.example.edu.tr
   MAIL_FROM="Kırk Sekiz <ilmek@example.edu.tr>"
   TRUST_PROXY=1
   ```

3. `docker compose up -d --build`. Migrasyonlar site açılmadan önce uygulanır.
4. Demo için örnek veri: `docker compose exec web node --import tsx --conditions=react-server scripts/seed.ts`. Bu komut dolu bir veritabanına dokunmaz; `--sifirla` üretimde çalışmaz. Demo kurulumunda `STUDENT_EMAIL_DOMAINS` listesine `ogr.ilmek.test` ekleyin.
5. Denetim: `https://SITE/api/health` `{"ok":true}` dönmelidir.

Güncelleme: `git pull`, yedek, `docker compose up -d --build`. Geri dönüş: önceki etikete geçip aynı komutu çalıştırın. Veritabanı şeması değiştiyse yedeği de geri yükleyin.

Tek süreçli barındırmada ayrı işleyici çalıştırmak yerine `WORKER_INLINE=1` verin. `.data` ya da `STORAGE_DIR` kalıcı bir disk olmalıdır.

## Vercel ve Neon ile yayına alma

Kalıcı disk ve sürekli çalışan süreç gerekmez: dosyalar veritabanında (`STORAGE_DRIVER=db`), arka plan işleri isteklerin ardından yürür. Bu ayarlar Vercel'de kendiliğinden seçilir.

1. Neon'da proje açın. Bölge: AWS Europe Central 1 (Frankfurt); [vercel.json](../vercel.json) işlevleri de Frankfurt'ta çalıştırır.
2. Vercel'de GitHub deposunu içe aktarın ve ortam değişkenlerini girin:

   | Değişken | Değer |
   |---|---|
   | `DATABASE_URL` | Neon'un havuzlu adresi (`-pooler` içerir) |
   | `DATABASE_URL_UNPOOLED` | Neon'un havuzsuz adresi; migrasyon bunu kullanır |
   | `APP_SECRET`, `CRON_SECRET` | En az 32 karakter, rastgele ve birbirinden farklı |
   | `VERCEL_SUPPORT_LARGE_REQUEST_BODY` | `1`. Gövde sınırını 4,5 MB'dan 20 MB'a çıkarır |
   | `STUDENT_EMAIL_DOMAINS` | Demo için sonuna `ogr.ilmek.test` eklenir |

3. Yayınlayın. Migrasyonlar derlemeden önce uygulanır, yalnızca üretim yayınında çalışır.
4. Demo verisi: `.env` dosyasında `CANLI_DATABASE_URL` (havuzsuz adres) tanımlayıp `npm run demo:yayinla`. Veri bu bilgisayarda kurulur, tek transaction'da aktarılır. Yenilemek için `-- --uzerine-yaz`; **canlıdaki bütün kayıtları siler.** Demo parolası `.data/canli-hesaplar.txt` dosyasındadır ve yenilemede değişmez.
5. Denetim: `https://SITE/api/health`.

`APP_URL` Vercel'in verdiği üretim adresinden alınır; kendi alan adınızda elle tanımlayın. Zamanlayıcı günde bir kez `/api/cron` adresini çağırır, daha sık çalışma için dışarıdan bir zamanlayıcı aynı adresi `Authorization: Bearer CRON_SECRET` başlığıyla çağırabilir.

## Yedekleme

`npm run db:backup` veritabanını ve yüklenen dosyaları tek dosyaya alır, AES-256-GCM ile şifreler. Anahtar `BACKUP_KEY`, yoksa `APP_SECRET` değeridir. **Anahtarı yedekten ayrı saklayın; kaybolursa yedek açılamaz.**

Docker'da günlük yedek için sunucunun zamanlayıcısına:

```
0 3 * * * cd /srv/ilmek && docker compose exec -T web node --import tsx scripts/backup.ts /yedek/ilmek-$(date +\%F).ilmek
```

Geri yükleme: `npm run db:restore -- backups/DOSYA.ilmek`. Dolu bir veritabanı için `--uzerine-yaz` gerekir. İşlem tek transaction içindedir: anahtar yanlışsa, dosya bozuksa ya da kayıt sayısı tutmuyorsa hiçbir şey değişmez. Eski dosya klasörü silinmez, `.eski-…` adıyla kenara alınır. Veritabanı kullanıcısının tabloların sahibi olması yeterlidir.

Öneri: günlük yedek, 30 gün saklama, haftada bir başka makineye kopya, dönemde bir geri yükleme denemesi. Aynı akış `tests/integration/backup.test.ts` ile her test koşusunda sınanır.
