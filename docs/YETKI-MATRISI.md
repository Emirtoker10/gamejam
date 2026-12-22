<!-- Bu dosya `npm run docs:api` ile koddan üretilir. -->
# Yetki matrisi

Roller etkinlik bazındadır; bir kişi aynı etkinlikte birden çok rol taşıyabilir. Kaynak: `src/lib/permissions.ts`.

| İzin | Açıklama | Sistem yöneticisi | Organizatör | Eğitmen | Yardımcı eğitmen | Jüri | Katılımcı |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `event.view` | Etkinliğin üyelere özel sayfalarını görme | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `event.manage` | Etkinlik ayarları, tema, SSS, üyeler, duyurular | ✓ | ✓ | – | – | – | – |
| `applications.review` | Başvuru, transkript, puanlama ve seçim | ✓ | ✓ | – | – | – | – |
| `trainings.manage` | Eğitim planı, eğitmen ataması, süre onayı | ✓ | ✓ | – | – | – | – |
| `attendance.manage` | Tüm yoklamaları yönetme | ✓ | ✓ | – | – | – | – |
| `teams.manage` | Takım oluşturma ve değiştirme | ✓ | ✓ | – | – | – | – |
| `jam.manage` | Yarışma teması, süre uzatma, oyun yayınlama | ✓ | ✓ | – | – | – | – |
| `jury.score` | Kendi jüri değerlendirmesini girme | – | – | – | – | ✓ | – |
| `results.manage` | Sonuç hesaplama ve ödüller | ✓ | ✓ | – | – | – | – |
| `support.handle` | Takım destek taleplerini üstlenme | ✓ | ✓ | ✓ | ✓ | – | – |
| `finance.manage` | Ücret, hakediş, bütçe, sponsor, envanter | ✓ | ✓ | – | – | – | – |
| `certificates.manage` | Belge verme ve iptal | ✓ | ✓ | – | – | – | – |
| `media.post` | Medya paylaşma, yorum, beğeni | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `media.moderate` | İçerik gizleme, bildirimleri kapatma | ✓ | ✓ | – | – | – | – |
| `reports.view` | İstatistikler ve dışa aktarma | ✓ | ✓ | – | – | – | – |
| `participate` | Yaratıcı girdi, takım alanı, teslim | – | – | – | – | – | ✓ |

## İzin dışında kişiye bağlı kurallar

| İşlem | Kural |
|---|---|
| `invitations.respond` | davet edilen aday |
| `applications.withdraw` | başvuru sahibi |
| `materials.add` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `questions.answer` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `materials.delete` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `trainings.reportActual` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `attendance.addSession` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `attendance.closeQr` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `attendance.mark` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `attendance.markRest` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `attendance.openQr` | eğitimin eğitmeni/yardımcısı ya da organizatör |
| `devlog.add` | takımın etkin üyesi |
| `tasks.add` | takımın etkin üyesi |
| `support.create` | takımın etkin üyesi |
| `tasks.delete` | takımın etkin üyesi |
| `teams.setDuty` | takımın etkin üyesi |
| `tasks.setStatus` | takımın etkin üyesi |
| `teams.update` | takımın etkin üyesi |
| `games.finalize` | takımın etkin üyesi |
| `games.save` | takımın etkin üyesi |
| `games.submitVersion` | takımın etkin üyesi |
| `comments.add` | etkinlik üyesi, görünür paylaşım |
| `posts.delete` | paylaşımın sahibi |
| `posts.report` | etkinlik üyesi, görünür paylaşım |
| `posts.like` | etkinlik üyesi, görünür paylaşım |

Başvuru sahibi ve ziyaretçi rol değildir: başvuru sahibi yalnızca kendi başvurusunu, ziyaretçi yalnızca yayımlanmış sayfaları görür. E-postasını doğrulayan ziyaretçi oylama açıkken oy verebilir.

Matrisin her hücresi `tests/integration/authorization.test.ts` içinde gerçek işlemlerle sınanır.
