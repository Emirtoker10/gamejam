# Gereksinim karşılıkları

Şartnamedeki bölümler, sistemdeki yeri ve iş kurallarının bulunduğu modül. `…` etkinliğin adresidir.

| Bölüm | Ekran | Modül |
|---|---|---|
| 01 Kullanıcı ve roller | `/yonetim/kullanicilar`, `/yonetim/…/ekip`, `/panel/profil` | `identity`, `lib/permissions` |
| 02 Etkinlik yönetimi | `/yonetim`, `/yonetim/…/ayarlar`, `tema`, `icerik` | `events` |
| 03 Başvuru | `/basvuru/…`, `/yonetim/…/form` | `applications` |
| 04 Değerlendirme | `/yonetim/…/basvurular` | `applications` |
| 05 Kabul ve davet | `/basvuru/…`, `/yonetim/…/epostalar` | `applications`, `lib/mail` |
| 06 Eğitimler | `/panel/…/egitimler` (liste ve takvim), `/yonetim/…/egitimler` | `trainings` |
| 07 Ücret ve hakediş | `/yonetim/…/ucretler`, `/panel/hakedis` | `finance` |
| 08 Yoklama | `/yonetim/…/yoklama`, `/panel/…/yoklama`, `/yoklama` | `attendance` |
| 09 Yaratıcı girdiler | `/panel/…/girdiler` | `teams` |
| 10 Takımlar | `/yonetim/…/takimlar`, `/panel/…/takim` | `teams` |
| 11 Game Jam | `/yonetim/…/yarisma`, `/panel/…/destek` | `jam` |
| 12 Oyun teslimi | `/panel/…/oyun`, `/oyunlar`, `/etkinlik/…/oyun/…` | `jam` |
| 13 Jüri ve ödüller | `/panel/…/juri`, `/yonetim/…/juri` | `jury` |
| 14 Duyuru ve bildirim | `/yonetim/…/duyurular`, `/panel/bildirimler` | `comms` |
| 15 Medya | `/panel/…/medya`, `/duvar/…` | `media` |
| 16 Belgeler | `/yonetim/…/belgeler`, `/panel/belgeler`, `/belge/sorgula` | `certificates` |
| 17 Organizasyon | `/yonetim/…/butce`, `organizasyon` | `finance` |
| 18 Arşiv | `/arsiv`, `/etkinlik/…` | `events` |
| 19 Panolar ve raporlar | `/yonetim/…`, `raporlar`, `/yonetim/karsilastirma` | `reports` |
| 20 Yapılandırılabilirlik | `/yonetim/…/kurallar`, `/yonetim/listeler` | `events/config` |
| 21–24 Mimari, veri, kimlik, güvenlik | [Mimari](MIMARI.md), [ER](ER-DIYAGRAMI.md), [Tehdit analizi](TEHDIT-ANALIZI.md) | `lib` |
| 25 Arayüz ve başarım | [Test raporu](TEST-RAPORU.md), [Başarım](raporlar/basarim.md) | `components` |
| 26 Kabul testleri | [Test raporu](TEST-RAPORU.md#kritik-kabul-testleri) | `tests` |
| 27 Teslim | [README](../README.md) | |
