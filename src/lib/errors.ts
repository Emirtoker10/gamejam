/** İş kuralı hataları: mesajları kullanıcıya gösterilmek üzere yazılmıştır. */
export class AppError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 503,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badInput = (message: string, fields?: Record<string, string>) => new AppError(422, message, fields);
export const unauthenticated = () => new AppError(401, "Bu işlem için giriş yapmalısınız.");
export const forbidden = (message = "Bu işlem için yetkiniz yok.") => new AppError(403, message);
export const notFound = (what = "Kayıt") => new AppError(404, `${what} bulunamadı.`);
export const conflict = (message: string) => new AppError(409, message);

type PgError = { code?: string; constraint?: string };
const UNIQUE: Record<string, string> = {
  applications_student_uq: "Bu öğrenci numarasıyla bu etkinliğe zaten başvuru yapılmış.",
  applications_user_uq: "Bu etkinliğe zaten başvurdunuz.",
  attendance_session_id_user_id_pk: "Bu oturum için yoklamanız zaten alınmış.",
  votes_event_id_user_id_pk: "Bu etkinlikte oyunuzu zaten kullandınız.",
  team_members_active_uq: "Katılımcı zaten bir takımda.",
  users_email_uq: "Bu e-posta adresi kayıtlı.",
  events_slug_unique: "Bu adres başka bir etkinlikte kullanılıyor.",
  teams_name_uq: "Bu takım adı kullanılıyor.",
  reports_uq: "Bu içeriği zaten bildirdiniz.",
  certificates_uq: "Bu belge zaten verilmiş.",
};

/** Bilinen veritabanı kısıt ihlallerini anlaşılır hataya çevirir; bilinmeyenler genel hata olarak kalır. */
export function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  const pg = ((error as { cause?: PgError })?.cause ?? error) as PgError;
  if (pg?.code === "23505") return conflict(UNIQUE[pg.constraint ?? ""] ?? "Bu kayıt zaten var.");
  if (pg?.code === "23503") return conflict("Bağlı kayıtlar nedeniyle işlem yapılamadı.");
  if (pg?.code === "23514") return badInput("Girilen değerler izin verilen aralığın dışında.");
  if (pg?.code === "P0001") return conflict("Arşivlenmiş etkinliğin kayıtları değiştirilemez.");
  if (pg?.code === "40001" || pg?.code === "40P01") return conflict("Aynı anda başka bir işlem yapıldı, tekrar deneyin.");
  if (pg?.code === "22P02") return notFound();
  return null;
}
