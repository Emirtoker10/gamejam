<!-- Bu dosya `npm run docs:api` ile koddan üretilir. -->
# API

Bütün yazma işlemleri `POST /api/v1/<modül>/<işlem>` biçimindedir. Gövde JSON ya da `multipart/form-data` olabilir. Toplam 115 işlem.

- Oturum: `HttpOnly` çerez. `Origin` başlığı siteyle aynı değilse istek 403 döner.
- Başarı: 200 ve JSON (`message`, `redirect` ya da işlem çıktısı). Hata: `{ "error": "…", "fields": { "alan": "…" } }`.
- Durum kodları: 400 okunamayan gövde, 422 geçersiz veri (alan bazında), 401 oturum yok, 403 yetki yok, 404 bulunamadı, 409 çakışma ya da arşiv kilidi, 413 büyük dosya, 429 hız sınırı.
- Etkinlik kimliği istemciden değil, işlem yapılan kayıttan çözülür. Böylece başka etkinliğin kaydına erişilemez.

## Okuma uçları

| Uç | Açıklama |
|---|---|
| `GET /api/health` | Uygulama ve veritabanı durumu |
| `GET /api/files/:id` | Yetki denetimli dosya; `Range` destekler |
| `GET /api/versions/:id` | Oyun sürümü ZIP indirme |
| `GET /api/certificates/:no` | Belge PDF |
| `GET /api/export/:etkinlik/:rapor?format=xlsx\|csv\|pdf` | Raporlar |
| `GET /api/qr/:oturum` | Süreli yoklama QR’ı |
| `GET /api/wall/:etkinlik` | Canlı fotoğraf duvarı |
| `GET /play/:bilet/*` | Yalıtılmış HTML5 oyun dosyaları |

## albums

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/albums/save` | Albüm oluşturur | İzin: `media.moderate` | – | `eventId` (uuid), `title` (string) |

## announcements

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/announcements/delete` | Duyuruyu siler | İzin: `event.manage` | – | `id` (uuid) |
| `/announcements/save` | Rol bazlı duyuru yayınlar ya da ileri tarihe planlar | İzin: `event.manage` | – | `eventId` (uuid), `title` (string), `body` (string), `audience`? (array), `isPublic` (boolean), `sendEmail` (boolean), `publishAt` (değer \| null) |

## applications

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/applications/autoSelect` | Puan sıralamasına göre asil/yedek/ret listelerini uygular | İzin: `applications.review` | – | `eventId` (uuid), `reserves` (integer), `rejectRest` (boolean) |
| `/applications/decide` | Gerekçeli manuel karar: asil, yedek, ret | İzin: `applications.review` | – | `applicationId` (uuid), `status` (accepted \| reserve \| rejected), `reason` (string) |
| `/applications/refreshGithub` | GitHub özetini arka planda yeniler | İzin: `applications.review` | 60 / 3600 sn | `applicationId` (uuid) |
| `/applications/score` | Organizatörün bağımsız puanı ve özel notu | İzin: `applications.review` | – | `applicationId` (uuid), `scores` (object), `note`? (string) |
| `/applications/submit` | Başvuru yapar ya da süre içinde günceller | Giriş yapan | 20 / 3600 sn | `eventId` (uuid), `fullName` (string), `studentNo` (string), `phone` (string), `departmentId` (uuid), `grade` (integer), `gpa` (number), `category` (programmer \| designer), `transcript` (değer \| null), `answers`? (object), `consent` (boolean) |
| `/applications/verifyStudent` | Öğrenci durumunu transkripte bakarak onaylar/reddeder | İzin: `applications.review` | – | `applicationId` (uuid), `status` (verified \| rejected \| pending) |
| `/applications/withdraw` | Kendi başvurusunu geri çeker | Kural: başvuru sahibi | – | `applicationId` (uuid) |

## attendance

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/attendance/addSession` | Eğitime ek yoklama oturumu açar | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `trainingId` (uuid), `label` (string), `startsAt` (değer) |
| `/attendance/checkIn` | QR koduyla yoklama verir | İzin: `participate` | 20 / 300 sn | `token` (string) |
| `/attendance/closeQr` | QR yoklamayı kapatır | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `sessionId` (uuid) |
| `/attendance/mark` | Manuel yoklama; her değişiklik geçmişe yazılır | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `sessionId` (uuid), `userId` (uuid), `status` (present \| late \| excused \| absent), `note`? (string) |
| `/attendance/markRest` | İşaretlenmemiş katılımcıları mazeretsiz devamsız yazar | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `sessionId` (uuid) |
| `/attendance/openQr` | QR yoklamayı süreli açar; önceki kodlar geçersizleşir | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `sessionId` (uuid), `minutes` (integer) |

## auth

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/auth/changePassword` | Parola değiştirir, diğer oturumları kapatır | Giriş yapan | 10 / 900 sn | `current`? (string), `password` (string) |
| `/auth/consumeLink` | Giriş bağlantısını kullanır | Herkese açık | 30 / 900 sn | `token` (string), `next`? (string) |
| `/auth/login` | Parolayla giriş | Herkese açık | 30 / 900 sn | `email` (string), `password` (string), `next`? (string) |
| `/auth/logout` | Oturumu kapatır | Giriş yapan | – | – |
| `/auth/requestLink` | Tek kullanımlık giriş bağlantısı ister | Herkese açık | 20 / 3600 sn | `email` (string), `next`? (string) |
| `/auth/requestReset` | Parola sıfırlama bağlantısı ister | Herkese açık | 20 / 3600 sn | `email` (string) |
| `/auth/revokeSession` | Kendi oturumlarından birini iptal eder | Giriş yapan | – | `sessionId` (uuid) |
| `/auth/setPassword` | Aktivasyon/sıfırlama bağlantısıyla parola belirler | Herkese açık | 30 / 900 sn | `token` (string), `password` (string), `next`? (string) |

## awards

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/awards/delete` | Ödülü siler | İzin: `results.manage` | – | `awardId` (uuid) |
| `/awards/save` | Ödül kategorisi ekler | İzin: `results.manage` | – | `eventId` (uuid), `name` (string), `prize`? (string), `basis` (overall \| criterion \| public \| manual), `rank`? (integer), `criterionId` (uuid \| null) |
| `/awards/setWinner` | Elle verilen ödülün kazananını seçer | İzin: `results.manage` | – | `awardId` (uuid), `gameId` (uuid \| null) |

## budget

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/budget/delete` | Bütçe kalemini siler | İzin: `finance.manage` | – | `id` (uuid) |
| `/budget/save` | Gelir/gider kalemi ekler | İzin: `finance.manage` | – | `eventId` (uuid), `direction` (income \| expense), `category` (string), `description`? (string), `planned` (number), `actual` (number), `entryDate` (string \| null) |

## certificates

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/certificates/issue` | Koşulu sağlayan herkese belge tanımlar | İzin: `certificates.manage` | – | `eventId` (uuid) |
| `/certificates/revoke` | Belgeyi gerekçeyle iptal eder | İzin: `certificates.manage` | – | `certificateId` (uuid), `reason` (string) |

## comments

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/comments/add` | Yorum yazar | Kural: etkinlik üyesi, görünür paylaşım | 60 / 3600 sn | `postId` (uuid), `body` (string) |
| `/comments/hide` | Yorumu gizler | İzin: `media.moderate` | – | `commentId` (uuid) |

## criteria

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/criteria/save` | Ölçüt kümesini kaydeder; ağırlık toplamı 100 olmalı | İzin: `event.manage` | – | `eventId` (uuid), `scope` (application \| jury), `rows` (array) |

## devlog

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/devlog/add` | Geliştirme günlüğüne kayıt ekler | Kural: takımın etkin üyesi | – | `teamId` (uuid), `title` (string), `body` (string) |

## earnings

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/earnings/adjust` | Onaylı süreyi gerekçeyle düzeltir; eski ve yeni değer kayda geçer | İzin: `finance.manage` | – | `earningId` (uuid), `minutes` (integer), `reason` (string) |
| `/earnings/approve` | Hakedişi onaylar; tutar ve tarife bu andan sonra sabittir | İzin: `finance.manage` | – | `earningId` (uuid) |
| `/earnings/pay` | Ödemeyi tarih ve açıklamayla işaretler | İzin: `finance.manage` | – | `earningId` (uuid), `paidOn` (string), `paymentNote`? (string) |

## emails

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/emails/retry` | Başarısız e-postayı yeniden sıraya alır | İzin: `event.manage` | – | `emailId` (uuid) |

## equipment

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/equipment/allocate` | Ekipmanı takıma tahsis eder; stok aşılamaz | İzin: `finance.manage` | – | `id` (uuid), `teamId` (uuid), `quantity` (integer) |
| `/equipment/delete` | Ekipmanı siler | İzin: `finance.manage` | – | `id` (uuid) |
| `/equipment/save` | Envantere ekipman ekler | İzin: `finance.manage` | – | `eventId` (uuid), `name` (string), `quantity` (integer), `note`? (string) |

## events

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/events/archive` | Etkinliği salt okunur arşive kaldırır ve anlık görüntüsünü saklar | İzin: `event.manage` | – | `eventId` (uuid) |
| `/events/create` | Etkinlik oluşturur; istenirse önceki etkinliğin ayarlarını kopyalar | Sistem yöneticisi | – | `name` (string), `year` (integer), `copyFromId` (uuid \| null) |
| `/events/reopen` | Arşivi yeniden açar (yalnızca sistem yöneticisi, gerekçeli) | Sistem yöneticisi | – | `eventId` (uuid), `reason` (string) |
| `/events/setStatus` | Taslak ↔ yayın | İzin: `event.manage` | – | `eventId` (uuid), `status` (draft \| published) |
| `/events/update` | Etkinlik bilgilerini, tarihlerini ve kontenjanlarını günceller | İzin: `event.manage` | – | `eventId` (uuid), `name` (string), `year` (integer), `tagline`? (string), `description`? (string), `location`? (string), `contactEmail`? (string), `contactPhone`? (string), `rules`? (string), `isListed` (boolean), `quotaProgrammer` (integer), `quotaDesigner` (integer), `applyOpensAt` (değer \| null), `applyClosesAt` (değer \| null), `confirmBy` (değer \| null), `campStartsAt` (değer \| null), `campEndsAt` (değer \| null), `inputsDueAt` (değer \| null), `jamStartsAt` (değer \| null), `jamEndsAt` (değer \| null), `juryDueAt` (değer \| null), `votingOpensAt` (değer \| null), `votingClosesAt` (değer \| null), `resultsAt` (değer \| null) |
| `/events/updateConfig` | İş kuralı ayarlarını günceller (öncelik, devam, takım, jüri, belge…) | İzin: `event.manage` | – | `eventId` (uuid), `config` (object) |

## faq

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/faq/delete` | Soru-cevap siler | İzin: `event.manage` | – | `id` (uuid) |
| `/faq/save` | Soru-cevap ekler | İzin: `event.manage` | – | `eventId` (uuid), `question` (string), `answer` (string) |

## feedback

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/feedback/save` | Eğitimi puanlar (eğitmen isim görmez) | İzin: `participate` | – | `trainingId` (uuid), `rating` (integer), `comment`? (string) |

## fees

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/fees/deleteRate` | Ücret tarifesini siler | İzin: `finance.manage` | – | `id` (uuid) |
| `/fees/saveRate` | Rol, kişi ve/veya eğitim bazlı saatlik ücret tanımlar | İzin: `finance.manage` | – | `eventId` (uuid), `role` (instructor \| assistant), `userId` (uuid \| null), `trainingId` (uuid \| null), `hourly` (number) |

## form

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/form/deleteField` | Başvuru formundan alan siler | İzin: `event.manage` | – | `id` (uuid) |
| `/form/saveField` | Başvuru formuna alan ekler ya da günceller | İzin: `event.manage` | – | `eventId` (uuid), `id` (uuid \| null), `label` (string), `hint`? (string), `type` (text \| textarea \| url \| number \| select \| checkbox), `options`? (string), `isRequired` (boolean), `isEnabled` (boolean) |

## games

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/games/finalize` | Jüriye gidecek sürümü seçer | Kural: takımın etkin üyesi | – | `versionId` (uuid) |
| `/games/publish` | Oyunu genel sayfada yayınlar ya da yayından kaldırır | İzin: `jam.manage` | – | `gameId` (uuid), `publish` (boolean) |
| `/games/save` | Oyun künyesini kaydeder (son tarihe kadar) | Kural: takımın etkin üyesi | – | `teamId` (uuid), `title` (string), `description`? (string), `genre`? (string), `engine`? (string), `technologies`? (string), `instructions`? (string), `videoUrl` (string \| null), `sourceUrl` (string \| null), `downloadUrl` (string \| null), `cover` (değer \| null), `shot1` (değer \| null), `shot2` (değer \| null), `shot3` (değer \| null), `shot4` (değer \| null) |
| `/games/submitVersion` | Yeni sürüm teslim eder (ZIP ya da indirme bağlantısı) | Kural: takımın etkin üyesi | – | `teamId` (uuid), `file` (değer \| null), `downloadUrl` (string \| null), `notes`? (string) |

## inputs

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/inputs/save` | Kavram, renk ve cümle girdilerini kaydeder | İzin: `participate` | – | `eventId` (uuid), `values` (object) |

## invitations

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/invitations/respond` | Adayın katılımını onaylaması ya da reddetmesi | Kural: davet edilen aday | – | `invitationId` (uuid), `accept` (boolean) |

## jam

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/jam/extend` | Tüm etkinlik ya da tek takım için gerekçeli süre uzatır | İzin: `jam.manage` | – | `eventId` (uuid), `teamId` (uuid \| null), `newEnd` (değer), `reason` (string) |
| `/jam/setTheme` | Yarışma temasını ve otomatik açıklanma zamanını belirler | İzin: `jam.manage` | – | `eventId` (uuid), `jamTheme` (string), `jamThemeNote`? (string), `revealAt` (değer) |

## lists

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/lists/saveDepartment` | Bölüm ekler | Sistem yöneticisi | – | `facultyId` (uuid), `name` (string) |
| `/lists/saveFaculty` | Fakülte/yüksekokul ekler | Sistem yöneticisi | – | `name` (string) |
| `/lists/toggleDepartment` | Bölümü başvuru formunda gösterir/gizler | Sistem yöneticisi | – | `departmentId` (uuid) |

## materials

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/materials/add` | Not, sunum, PDF, kaynak kod, video ya da bağlantı paylaşır | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `trainingId` (uuid), `kind` (note \| slides \| pdf \| code \| video \| link), `title` (string), `body`? (string), `url` (string \| null), `file` (değer \| null) |
| `/materials/delete` | Materyali kaldırır | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `materialId` (uuid) |

## meals

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/meals/delete` | İkram planını siler | İzin: `finance.manage` | – | `id` (uuid) |
| `/meals/save` | Yemek/ikram planlar | İzin: `finance.manage` | – | `eventId` (uuid), `servedAt` (değer), `name` (string), `headcount` (integer), `unitCost` (number) |

## members

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/members/add` | Organizatör, eğitmen, yardımcı veya jüri atar; hesabı yoksa açar | İzin: `event.manage` | – | `eventId` (uuid), `email` (string), `name` (string), `role` (organizer \| instructor \| assistant \| jury) |
| `/members/remove` | Görevi kaldırır (katılımcı hariç) | İzin: `event.manage` | – | `eventId` (uuid), `userId` (uuid), `role` (organizer \| instructor \| assistant \| jury) |

## notifications

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/notifications/readAll` | Tüm bildirimleri okundu yapar | Giriş yapan | – | – |

## orgTasks

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/orgTasks/delete` | Organizasyon görevini siler | İzin: `event.manage` | – | `id` (uuid) |
| `/orgTasks/save` | Organizatörler arasında görev dağıtır | İzin: `event.manage` | – | `eventId` (uuid), `title` (string), `assigneeId` (uuid \| null), `dueAt` (değer \| null) |
| `/orgTasks/setStatus` | Organizasyon görevinin durumunu değiştirir | İzin: `event.manage` | – | `id` (uuid), `status` (todo \| doing \| done) |

## participants

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/participants/remove` | Katılımcıyı etkinlikten ayırır; takım ve etkinlik yetkileri anında biter | İzin: `teams.manage` | – | `eventId` (uuid), `userId` (uuid), `reason` (string) |

## posts

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/posts/create` | Fotoğraf/video paylaşır | İzin: `media.post` | 60 / 3600 sn | `eventId` (uuid), `file` (değer), `caption`? (string), `visibility`? (public \| event), `albumId` (uuid \| null), `users`? (array), `teams`? (array) |
| `/posts/delete` | Kendi paylaşımını siler | Kural: paylaşımın sahibi | – | `postId` (uuid) |
| `/posts/like` | Beğenir ya da beğeniyi geri alır | Kural: etkinlik üyesi, görünür paylaşım | 300 / 3600 sn | `postId` (uuid) |
| `/posts/moderate` | Paylaşımı gizler/gösterir ve açık bildirimleri kapatır | İzin: `media.moderate` | – | `postId` (uuid), `hide` (boolean) |
| `/posts/report` | Uygunsuz içeriği bildirir | Kural: etkinlik üyesi, görünür paylaşım | 20 / 3600 sn | `postId` (uuid), `reason` (string) |

## profile

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/profile/erase` | Kendi hesabını ve kişisel verilerini siler | Giriş yapan | 5 / 3600 sn | `confirm` (string) |
| `/profile/update` | Profil bilgilerini günceller | Giriş yapan | – | `name` (string), `phone`? (string), `title`? (string), `bio`? (string), `githubUrl` (string \| null), `portfolioUrl` (string \| null), `avatar` (değer \| null) |

## questions

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/questions/answer` | Soruyu yanıtlar | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `questionId` (uuid), `answer` (string) |
| `/questions/ask` | Eğitim hakkında soru sorar | İzin: `participate` | 30 / 3600 sn | `trainingId` (uuid), `body` (string) |

## results

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/results/finalize` | Nihai sıralamayı ve otomatik ödülleri hesaplar | İzin: `results.manage` | – | `eventId` (uuid) |

## reviews

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/reviews/reopen` | Onaylı değerlendirmeyi gerekçeyle jüriye geri açar | İzin: `results.manage` | – | `reviewId` (uuid), `reason` (string) |
| `/reviews/save` | Kendi değerlendirmesini taslak kaydeder ya da onaylar | İzin: `jury.score` | – | `gameId` (uuid), `scores` (object), `feedback`? (string), `submit` (boolean) |

## sponsors

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/sponsors/delete` | Sponsoru siler | İzin: `finance.manage` | – | `id` (uuid) |
| `/sponsors/save` | Sponsor ekler (nakdi/ayni destek) | İzin: `finance.manage` | – | `eventId` (uuid), `name` (string), `url` (string \| null), `tier` (string), `cashAmount` (number), `inKind`? (string), `inKindValue` (number), `logo` (değer \| null) |

## support

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/support/create` | Eğitmenlerden destek ister | Kural: takımın etkin üyesi | 20 / 3600 sn | `teamId` (uuid), `title` (string), `body` (string) |
| `/support/handle` | Destek talebini üstlenir ya da çözüldü işaretler | İzin: `support.handle` | – | `supportId` (uuid), `action` (take \| resolve), `resolution`? (string) |

## tasks

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/tasks/add` | Takım görevi ekler | Kural: takımın etkin üyesi | – | `teamId` (uuid), `title` (string), `assigneeId` (uuid \| null) |
| `/tasks/delete` | Görevi siler | Kural: takımın etkin üyesi | – | `taskId` (uuid) |
| `/tasks/setStatus` | Görev durumunu değiştirir | Kural: takımın etkin üyesi | – | `taskId` (uuid), `status` (todo \| doing \| done) |

## teams

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/teams/apply` | Ön izlemeyi uygular; varsa önceki takımların yerine geçer | İzin: `teams.manage` | – | `runId` (uuid), `reason`? (string) |
| `/teams/move` | Katılımcıyı gerekçeyle takıma ekler, taşır ya da çıkarır | İzin: `teams.manage` | – | `eventId` (uuid), `userId` (uuid), `toTeamId` (uuid \| null), `reason` (string) |
| `/teams/preview` | Kurala uygun rastgele takım ön izlemesi üretir | İzin: `teams.manage` | – | `eventId` (uuid) |
| `/teams/setDuty` | Kendi takım görevini yazar | Kural: takımın etkin üyesi | – | `teamId` (uuid), `duty`? (string) |
| `/teams/update` | Takım profilini düzenler | Kural: takımın etkin üyesi | – | `teamId` (uuid), `name` (string), `about`? (string), `repoUrl` (string \| null), `logo` (değer \| null) |

## templates

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/templates/saveCertificate` | Belge şablonunu değiştirir | İzin: `certificates.manage` | – | `eventId` (uuid), `kind` (participant \| instructor \| assistant \| jury \| award), `title` (string), `body` (string), `signatory`? (string) |
| `/templates/saveEmail` | E-posta şablonunu etkinliğe özel değiştirir | İzin: `event.manage` | – | `eventId` (uuid), `key` (magic \| reset \| account \| application_received \| application_accepted \| application_reserve \| application_rejected \| announcement \| reminder), `subject` (string), `body` (string) |

## theme

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/theme/update` | Etkinliğin görsel temasını günceller | İzin: `event.manage` | – | `eventId` (uuid), `ground` (string), `accent` (string), `thread` (string), `font` (gabarito \| handjet \| onest \| serif \| mono), `hero` (weave \| cover \| plain), `sections` (array), `logo` (değer \| null), `cover` (değer \| null), `background` (değer \| null) |

## trainings

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/trainings/approveActual` | Gerçekleşen süreyi onaylar ve hakedişleri otomatik oluşturur | İzin: `finance.manage` | – | `trainingId` (uuid), `minutes` (integer) |
| `/trainings/delete` | Hakedişi oluşmamış eğitimi siler | İzin: `trainings.manage` | – | `trainingId` (uuid) |
| `/trainings/reportActual` | Gerçekleşen süreyi bildirir; ücret için organizatör onayı gerekir | Kural: eğitimin eğitmeni/yardımcısı ya da organizatör | – | `trainingId` (uuid), `minutes` (integer) |
| `/trainings/save` | Eğitim planlar ya da günceller; değişikliği ilgililere bildirir | İzin: `trainings.manage` | – | `eventId` (uuid), `trainingId` (uuid \| null), `title` (string), `description`? (string), `location`? (string), `startsAt` (değer), `plannedMinutes` (integer), `instructors`? (array), `assistants`? (array) |

## users

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/users/create` | Hesap açar ve aktivasyon bağlantısı gönderir | Sistem yöneticisi | – | `email` (string), `name` (string), `isAdmin` (boolean) |
| `/users/erase` | Bir kullanıcının kişisel verilerini siler (KVKK talebi) | Sistem yöneticisi | – | `userId` (uuid) |
| `/users/setFlags` | Hesabı etkinleştirir/pasifleştirir, yöneticilik verir/alır | Sistem yöneticisi | – | `userId` (uuid), `isActive` (boolean), `isAdmin` (boolean) |

## votes

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/votes/cast` | Halkın favorisi oyu (hesap başına bir) | Giriş yapan | 20 / 3600 sn | `gameId` (uuid) |

## workspaces

| Uç | Ne yapar | Erişim | Hız sınırı | Alanlar (? isteğe bağlı) |
|---|---|---|---|---|
| `/workspaces/assign` | Takıma çalışma alanı verir | İzin: `finance.manage` | – | `eventId` (uuid), `teamId` (uuid), `workspaceId` (uuid \| null) |
| `/workspaces/delete` | Çalışma alanını siler | İzin: `finance.manage` | – | `id` (uuid) |
| `/workspaces/save` | Çalışma alanı ekler | İzin: `finance.manage` | – | `eventId` (uuid), `name` (string), `capacity` (integer) |
