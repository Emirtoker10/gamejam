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

## Yedekleme

`npm run db:backup` veritabanını ve yüklenen dosyaları tek dosyaya alır, AES-256-GCM ile şifreler. Anahtar `BACKUP_KEY`, yoksa `APP_SECRET` değeridir. **Anahtarı yedekten ayrı saklayın; kaybolursa yedek açılamaz.**

Docker'da günlük yedek için sunucunun zamanlayıcısına:

```
0 3 * * * cd /srv/ilmek && docker compose exec -T web node --import tsx scripts/backup.ts /yedek/ilmek-$(date +\%F).ilmek
```

Geri yükleme: `npm run db:restore -- backups/DOSYA.ilmek`. Dolu bir veritabanı için `--uzerine-yaz` gerekir. İşlem tek transaction içindedir: anahtar yanlışsa, dosya bozuksa ya da kayıt sayısı tutmuyorsa hiçbir şey değişmez. Eski dosya klasörü silinmez, `.eski-…` adıyla kenara alınır. Veritabanı kullanıcısının süper kullanıcı olması gerekir (Compose kurulumunda öyledir).

Öneri: günlük yedek, 30 gün saklama, haftada bir başka makineye kopya, dönemde bir geri yükleme denemesi. Aynı akış `tests/integration/backup.test.ts` ile her test koşusunda sınanır.
