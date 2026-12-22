/** Yetki matrisi. Rol → izin eşlemesi yalnızca burada tanımlanır; docs/YETKI-MATRISI.md bundan üretilir. */
export const EVENT_ROLES = ["organizer", "instructor", "assistant", "jury", "participant"] as const;
export type EventRole = (typeof EVENT_ROLES)[number];

export const PERMISSIONS = {
  "event.view": "Etkinliğin üyelere özel sayfalarını görme",
  "event.manage": "Etkinlik ayarları, tema, SSS, üyeler, duyurular",
  "applications.review": "Başvuru, transkript, puanlama ve seçim",
  "trainings.manage": "Eğitim planı, eğitmen ataması, süre onayı",
  "attendance.manage": "Tüm yoklamaları yönetme",
  "teams.manage": "Takım oluşturma ve değiştirme",
  "jam.manage": "Yarışma teması, süre uzatma, oyun yayınlama",
  "jury.score": "Kendi jüri değerlendirmesini girme",
  "results.manage": "Sonuç hesaplama ve ödüller",
  "support.handle": "Takım destek taleplerini üstlenme",
  "finance.manage": "Ücret, hakediş, bütçe, sponsor, envanter",
  "certificates.manage": "Belge verme ve iptal",
  "media.post": "Medya paylaşma, yorum, beğeni",
  "media.moderate": "İçerik gizleme, bildirimleri kapatma",
  "reports.view": "İstatistikler ve dışa aktarma",
  participate: "Yaratıcı girdi, takım alanı, teslim",
} as const;
export type Permission = keyof typeof PERMISSIONS;

const everyone: Permission[] = ["event.view", "media.post"];
export const ROLE_PERMISSIONS: Record<EventRole, readonly Permission[]> = {
  organizer: (Object.keys(PERMISSIONS) as Permission[]).filter((p) => p !== "jury.score" && p !== "participate"),
  instructor: [...everyone, "support.handle"],
  assistant: [...everyone, "support.handle"],
  jury: [...everyone, "jury.score"],
  participant: [...everyone, "participate"],
};

/** Sistem yöneticisi her etkinliği yönetir; ancak jüri puanı ve katılımcı işlemleri kişiye bağlıdır. */
const PERSONAL: readonly Permission[] = ["jury.score", "participate"];

export function roleCan(roles: readonly EventRole[], isAdmin: boolean, permission: Permission) {
  if (isAdmin && !PERSONAL.includes(permission)) return true;
  return roles.some((r) => ROLE_PERMISSIONS[r].includes(permission));
}

export const ROLE_LABELS: Record<EventRole, string> = {
  organizer: "Organizatör", instructor: "Eğitmen", assistant: "Yardımcı eğitmen", jury: "Jüri", participant: "Katılımcı",
};
