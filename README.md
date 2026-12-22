# İlmek

Balıkesir Üniversitesi Oyun Geliştirme Kampı ve Game Jam etkinliklerini başvurudan arşive kadar yöneten web platformu. İleri İnternet Programlama dönem projesi.

**Fikir.** Yağcıbedir halısında her düğüm bir pikseldir. İlmek'te her katılımcı iki kavram, iki renk ve bir cümle bırakır; sistem bunlardan takımın halı motifini dokur. Etkinlik ilerledikçe ana sayfadaki halı da aşağıdan yukarı dokunur, etkinlik bitince motifleriyle arşive kalkar.

**İçindeki oyun: Alt Üst.** Platformla birlikte gelen özgün bir HTML5 bulmacası ([games/alt-ust](games/alt-ust)). Bir mekiksin; her adımda kumaşın bir üstünden, bir altından geçersin. İlmekleri üstteyken toplar, güvelerin altından süzülürsün. 14 bölümün tamamı bir çözücüyle doğrulanır. Örnek veride 2025 etkinliğinin birincisidir ve tarayıcıda yalıtılmış olarak oynanır.

## Çalıştırma

Yalnızca Node.js 22 gerekir. PostgreSQL ayrıca kurulmaz; geliştirme için gömülü sürüm kullanılır.

```
npm install
npm run dev
```

İlk çalıştırmada `.env` üretilir, veritabanı kurulur, örnek veri eklenir. Site http://localhost:3000 adresinde açılır. Demo hesaplarının adresleri ve rastgele üretilen ortak parolası `.data/demo-hesaplar.txt` dosyasına yazılır.

| Rol | Demo hesabı |
|---|---|
| Sistem yöneticisi | yonetici@ilmek.test |
| Organizatör | organizator@ilmek.test |
| Eğitmen | egitmen@ilmek.test |
| Yardımcı eğitmen | yardimci@ilmek.test |
| Jüri | juri@ilmek.test |
| Katılımcı | katilimci@ogr.ilmek.test |
| Aday (henüz başvurmamış) | aday@ogr.ilmek.test |

Örnek etkinlikler: **Elibelinde Oyun Kampı** (başvuru açık), **Koçboynuzu Game Jam** (yarışma sürüyor), **Pıtrak** ve **Suyolu Game Jam** (tamamlandı, arşivde). Bütün kişiler uydurmadır. Tarihler kurulum gününe göre hesaplanır.

Geliştirme ortamında e-posta gönderilmez; iletiler `.data/mail` klasörüne yazılır.

## Komutlar

| Komut | İş |
|---|---|
| `npm run dev` | Veritabanı, site ve arka plan işleyicisi |
| `npm test` | Birim ve entegrasyon testleri |
| `npm run build` ve `npm run test:e2e` | Uçtan uca, güvenlik, erişilebilirlik ve telefon testleri |
| `npm run test:perf` | Başarım testi (çalışan üretim derlemesine karşı) |
| `npm run db:seed -- --sifirla` | Veritabanını silip örnek veriyi yeniden kurar |
| `npm run db:backup`, `npm run db:restore` | Şifreli yedek alma ve geri yükleme |
| `npm run docs:api` | API, yetki matrisi ve ER belgelerini koddan üretir |

## Belgeler

- [Kurulum ve yayına alma](docs/KURULUM.md), [yedekleme](docs/KURULUM.md#yedekleme)
- [Mimari ve teknoloji gerekçeleri](docs/MIMARI.md), [ER diyagramı](docs/ER-DIYAGRAMI.md)
- [Yetki matrisi](docs/YETKI-MATRISI.md), [API](docs/API.md)
- [Tehdit analizi](docs/TEHDIT-ANALIZI.md)
- [Test raporu](docs/TEST-RAPORU.md), [başarım raporu](docs/raporlar/basarim.md)
- [Gereksinim karşılıkları](docs/GEREKSINIMLER.md), [bilinen sınırlılıklar](docs/SINIRLILIKLAR.md)
- [Sürüm notları](CHANGELOG.md)
