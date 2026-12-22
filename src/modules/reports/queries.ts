import { and, asc, desc, eq, sql } from "drizzle-orm";
import { t, type Exec } from "@/db/client";
import { fmtDate, fmtDateTime, fmtHours } from "@/lib/format";
import { ROLE_LABELS, type Permission } from "@/lib/permissions";
import { rankedApplications } from "../applications/queries";
import { attendanceReport } from "../attendance/queries";
import { eventStats, type EventStats } from "../events/archive";
import { budgetSummary, listEarnings } from "../finance/queries";
import { computeRanking } from "../jury/commands";
import { getEvent } from "../shared";

export const LABELS: Record<string, string> = {
  submitted: "Bekliyor", accepted: "Asil", reserve: "Yedek", rejected: "Ret", withdrawn: "Geri çekildi", programmer: "Programcı", designer: "Tasarımcı",
  pending: "Bekliyor", verified: "Doğrulandı", approved: "Onaylandı", paid: "Ödendi", present: "Katıldı", late: "Geç", excused: "Mazeretli", absent: "Devamsız",
  declined: "Reddetti", expired: "Süresi doldu", draft: "Taslak", published: "Yayında", todo: "Yapılacak", doing: "Sürüyor", done: "Bitti", open: "Açık", assigned: "Üstlenildi", resolved: "Çözüldü",
  queued: "Sırada", sending: "Gönderiliyor", sent: "Gönderildi", failed: "Başarısız", archived: "Arşiv", instructor: "Eğitmen", assistant: "Yardımcı eğitmen",
};
export const label = (v: string | null | undefined) => (v ? LABELS[v] ?? v : "—");
type Slice = { label: string; value: number };

export async function applicationCharts(tx: Exec, eventId: string) {
  const group = async (expr: ReturnType<typeof sql>, join = sql``) => {
    const { rows } = await tx.execute<{ label: string; value: number }>(sql`select ${expr}::text as label, count(*)::int as value from applications a ${join} where a.event_id = ${eventId} and a.status <> 'withdrawn' group by 1 order by 2 desc, 1 limit 12`);
    return rows.map((r) => ({ label: label(r.label), value: r.value })) as Slice[];
  };
  const dep = sql`join departments d on d.id = a.department_id join faculties f on f.id = d.faculty_id`;
  const [status, category, grade, faculty, department, returning] = await Promise.all([
    group(sql`a.status`), group(sql`a.category`), group(sql`case when a.grade = 0 then 'Hazırlık' else a.grade || '. sınıf' end`), group(sql`f.name`, dep), group(sql`d.name`, dep),
    group(sql`case when exists (select 1 from applications p where p.student_no = a.student_no and p.event_id <> a.event_id and p.created_at < a.created_at) then 'Tekrar başvuran' else 'İlk kez' end`),
  ]);
  return { status, category, grade, faculty, department, returning };
}

export async function yearComparison(tx: Exec) {
  const events = await tx.select({ id: t.events.id, name: t.events.name, year: t.events.year, status: t.events.status, slug: t.events.slug, snapshot: t.events.archiveSnapshot }).from(t.events).orderBy(desc(t.events.year), desc(t.events.createdAt)).limit(12);
  return Promise.all(events.map(async ({ snapshot, ...e }) => {
    const budget = await budgetSummary(tx, e.id);
    return { ...e, stats: (snapshot?.stats as EventStats | undefined) ?? await eventStats(tx, e.id), income: budget.income, expense: budget.expense };
  }));
}

export type Table = { title: string; columns: string[]; rows: (string | number | null)[][] };
/** Her raporun kendi izni vardır; ücret raporu ile başvuru raporu aynı yetkiyle açılmaz. */
export const REPORTS: Record<string, { label: string; permission: Permission; build: (tx: Exec, eventId: string) => Promise<Table> }> = {
  basvurular: { label: "Başvurular", permission: "applications.review", async build(tx, eventId) {
    const { rows } = await rankedApplications(tx, await getEvent(tx, eventId), { page: 1, pageSize: 10_000, sort: "score" });
    return { title: "Başvurular", columns: ["Sıra", "Ad soyad", "Öğrenci no", "E-posta", "Fakülte", "Bölüm", "Sınıf", "GNO", "Kategori", "Durum", "Öğrenci durumu", "Davet", "Yedek sırası", "Tekrar başvuru", "Puan"],
      rows: rows.map((r, i) => [i + 1, r.fullName, r.studentNo, r.email, r.faculty, r.department, r.grade, r.gpa, label(r.category), label(r.status), label(r.studentStatus), label(r.invitation), r.reserveRank, r.returning ? "Evet" : "Hayır", Math.round(r.total * 100) / 100]) };
  } },
  hakedisler: { label: "Hakedişler", permission: "finance.manage", async build(tx, eventId) {
    const rows = await listEarnings(tx, { eventId });
    return { title: "Eğitmen hakedişleri", columns: ["Kişi", "Görev", "Eğitim", "Tarih", "Planlanan (dk)", "Onaylanan (dk)", "Saatlik (₺)", "Tutar (₺)", "Durum", "Ödeme tarihi", "Açıklama", "Düzeltme sayısı"],
      rows: rows.map((r) => [r.name, ROLE_LABELS[r.role], r.training, fmtDate(r.startsAt), r.plannedMinutes, r.minutes, r.hourly, r.amount, label(r.status), r.paidOn, r.paymentNote, r.adjustments.length]) };
  } },
  yoklama: { label: "Devam durumu", permission: "attendance.manage", async build(tx, eventId) {
    const r = await attendanceReport(tx, eventId);
    return { title: "Devam durumu", columns: ["Katılımcı", ...r.sessions.map((s) => `${s.training} – ${s.label}`), "Devam (%)", "Koşul"],
      rows: r.rows.map((p) => [p.name, ...p.statuses.map((s) => label(s ?? "absent")), p.rate === null ? null : Math.round(p.rate * 10) / 10, p.standing === "failing" ? "Sağlamıyor" : "Sağlıyor"]) };
  } },
  egitimler: { label: "Eğitim saatleri", permission: "reports.view", async build(tx, eventId) {
    const rows = await tx.select({ title: t.trainings.title, at: t.trainings.startsAt, planned: t.trainings.plannedMinutes, actual: t.trainings.actualMinutes, ok: t.trainings.actualApprovedAt, rating: sql<number | null>`(select round(avg(rating), 1)::float8 from training_feedback f where f.training_id = ${t.trainings.id})` }).from(t.trainings).where(eq(t.trainings.eventId, eventId)).orderBy(asc(t.trainings.startsAt));
    return { title: "Eğitim saatleri", columns: ["Eğitim", "Tarih", "Planlanan", "Gerçekleşen", "Onay", "Ortalama puan"], rows: rows.map((r) => [r.title, fmtDateTime(r.at), fmtHours(r.planned), r.actual === null ? null : fmtHours(r.actual), r.ok ? "Onaylı" : "Bekliyor", r.rating]) };
  } },
  sonuclar: { label: "Jüri sonuçları", permission: "results.manage", async build(tx, eventId) {
    const { ranking, criteria } = await computeRanking(tx, eventId);
    return { title: "Jüri sonuçları", columns: ["Sıra", "Oyun", "Takım", ...criteria.map((c) => `${c.name} (%${c.weight})`), "Puan", "Değerlendirme", "Halk oyu"], rows: ranking.map((r) => [r.rank, r.title, r.teamName, ...criteria.map((c) => r.byCriterion[c.id] ?? 0), r.score, r.reviews, r.votes]) };
  } },
  butce: { label: "Bütçe", permission: "finance.manage", async build(tx, eventId) {
    const b = await budgetSummary(tx, eventId);
    return { title: "Etkinlik maliyet raporu", columns: ["Tür", "Kategori", "Açıklama", "Planlanan (₺)", "Gerçekleşen (₺)"], rows: [
      ...b.sponsors.map((s) => ["Gelir", "Sponsor (nakdi)", s.name, s.cashAmount, s.cashAmount]), ...b.sponsors.filter((s) => s.inKind).map((s) => ["Ayni destek", s.name, s.inKind, null, s.inKindValue]),
      ...b.entries.map((e) => [e.direction === "income" ? "Gelir" : "Gider", e.category, e.description, e.planned, e.actual]),
      ["Gider", "Eğitmen ücretleri", `${fmtHours(b.staff.minutes)} eğitim`, null, b.staff.total], ["Gider", "Yemek ve ikram", "", null, b.mealCost], ["Toplam", "Gelir", "", b.plannedIncome, b.income], ["Toplam", "Gider", "", b.plannedExpense, b.expense], ["Toplam", "Fark", "", null, b.balance]] };
  } },
};

export const auditTrail = (tx: Exec, eventId: string | null, page = 1, size = 40) => tx.select({ id: t.auditLogs.id, at: t.auditLogs.at, action: t.auditLogs.action, data: t.auditLogs.data, actor: t.users.name })
  .from(t.auditLogs).leftJoin(t.users, eq(t.users.id, t.auditLogs.actorId)).where(and(eventId ? eq(t.auditLogs.eventId, eventId) : undefined)).orderBy(desc(t.auditLogs.at)).limit(size + 1).offset((page - 1) * size);
