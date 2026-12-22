import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { t, type Exec } from "@/db/client";

export type Filters = {
  q?: string; status?: string; category?: string; grade?: string; departmentId?: string; facultyId?: string; student?: string;
  returning?: string; sort?: string; page: number; pageSize: number;
};
export type RankedRow = {
  id: string; fullName: string; studentNo: string; email: string; department: string; faculty: string; grade: number; gpa: number; category: "programmer" | "designer";
  status: string; studentStatus: string; reserveRank: number | null; invitation: string | null; reviewers: number; average: number | null; returning: boolean; total: number; createdAt: Date;
};

const SORTS: Record<string, SQL> = {
  score: sql`total desc, gpa desc, created_at asc`, gpa: sql`gpa desc, id`, name: sql`full_name asc, id`, newest: sql`created_at desc, id`, reserve: sql`reserve_rank asc nulls last, id`,
};

/**
 * Puan sıralaması tek sorguda: tüm ölçütleri dolduran değerlendiricilerin ağırlıklı ortalaması + sınıf önceliği + önceki ret önceliği.
 * Filtre, sıralama ve sayfalama sunucudadır; sıralama anahtarı istemciden gelen metin değil sabit listedir.
 */
export async function rankedApplications(tx: Exec, event: typeof t.events.$inferSelect, f: Filters) {
  const cfg = event.config.application;
  const grades = cfg.priorityGrades.length ? sql.join(cfg.priorityGrades.map((g) => sql`${g}`), sql`, `) : sql`-1`;
  const where: SQL[] = [sql`true`];
  if (f.q) where.push(sql`(full_name ilike ${`%${f.q.replace(/[%_\\]/g, "\\$&")}%`} or student_no like ${`${f.q.replace(/[%_\\]/g, "\\$&")}%`})`);
  if (f.status) where.push(sql`status::text = ${f.status}`);
  if (f.category) where.push(sql`category::text = ${f.category}`);
  if (f.grade) where.push(sql`grade::text = ${f.grade}`);
  if (f.departmentId) where.push(sql`department_id::text = ${f.departmentId}`);
  if (f.facultyId) where.push(sql`faculty_id::text = ${f.facultyId}`);
  if (f.student) where.push(sql`student_status::text = ${f.student}`);
  if (f.returning === "1") where.push(sql`returning_applicant`);

  const { rows } = await tx.execute<Record<string, unknown>>(sql`
    with crit as (select id, weight, min_score, max_score from criteria where event_id = ${event.id} and scope = 'application'),
    per_reviewer as (
      select s.application_id, sum((s.score - c.min_score)::numeric / (c.max_score - c.min_score) * c.weight) as total
      from application_scores s join crit c on c.id = s.criterion_id
      group by s.application_id, s.reviewer_id having count(*) = (select count(*) from crit)),
    averages as (select application_id, avg(total) as average, count(*)::int as reviewers from per_reviewer group by application_id),
    base as (
      select a.*, d.name as department, d.faculty_id, fc.name as faculty, i.status::text as invitation, v.average, coalesce(v.reviewers, 0) as reviewers,
        exists (select 1 from applications p where p.student_no = a.student_no and p.event_id <> a.event_id and p.status = 'rejected' and p.created_at < a.created_at) as returning_applicant
      from applications a join departments d on d.id = a.department_id join faculties fc on fc.id = d.faculty_id
      left join invitations i on i.application_id = a.id left join averages v on v.application_id = a.id
      where a.event_id = ${event.id}),
    scored as materialized ( -- süzgeç tahmini yanlış plana (iç içe döngü) yol açmasın
      select *, coalesce(average, 0) + case when grade in (${grades}) then ${cfg.gradeBonus}::numeric else 0 end
        + case when returning_applicant then ${cfg.returningBonus}::numeric else 0 end as total from base)
    select *, count(*) over ()::int as full_count from scored where ${sql.join(where, sql` and `)}
    order by ${SORTS[f.sort ?? "score"] ?? SORTS.score!} limit ${f.pageSize} offset ${(f.page - 1) * f.pageSize}`);

  return {
    count: Number(rows[0]?.full_count ?? 0),
    rows: rows.map((r): RankedRow => ({
      id: r.id as string, fullName: r.full_name as string, studentNo: r.student_no as string, email: r.email as string, department: r.department as string, faculty: r.faculty as string,
      grade: Number(r.grade), gpa: Number(r.gpa), category: r.category as RankedRow["category"], status: r.status as string, studentStatus: r.student_status as string,
      reserveRank: r.reserve_rank as number | null, invitation: r.invitation as string | null, reviewers: Number(r.reviewers), average: r.average === null ? null : Number(r.average),
      returning: r.returning_applicant as boolean, total: Number(r.total), createdAt: new Date(r.created_at as string),
    })),
  };
}

export async function applicationDetail(tx: Exec, applicationId: string, viewerId: string) {
  const [app] = await tx.select().from(t.applications).where(eq(t.applications.id, applicationId));
  if (!app) return null;
  const [dep, fields, criteria, scores, notes, github, history, invitation, file] = await Promise.all([
    tx.select({ name: t.departments.name, faculty: t.faculties.name }).from(t.departments).innerJoin(t.faculties, eq(t.faculties.id, t.departments.facultyId)).where(eq(t.departments.id, app.departmentId)),
    tx.select().from(t.formFields).where(eq(t.formFields.eventId, app.eventId)).orderBy(asc(t.formFields.position)),
    tx.select().from(t.criteria).where(and(eq(t.criteria.eventId, app.eventId), eq(t.criteria.scope, "application"))).orderBy(asc(t.criteria.position)),
    // Bağımsızlık: başka organizatörün puanı yalnızca kendi puanını girdikten sonra ortalama olarak görülür.
    tx.select().from(t.applicationScores).where(and(eq(t.applicationScores.applicationId, applicationId), eq(t.applicationScores.reviewerId, viewerId))),
    tx.select().from(t.applicationNotes).where(and(eq(t.applicationNotes.applicationId, applicationId), eq(t.applicationNotes.reviewerId, viewerId))),
    tx.select().from(t.githubSnapshots).where(eq(t.githubSnapshots.applicationId, applicationId)),
    tx.select({ event: t.events.name, year: t.events.year, status: t.applications.status }).from(t.applications).innerJoin(t.events, eq(t.events.id, t.applications.eventId))
      .where(and(eq(t.applications.studentNo, app.studentNo), sql`${t.applications.id} <> ${app.id}`)),
    tx.select().from(t.invitations).where(eq(t.invitations.applicationId, applicationId)),
    app.transcriptFileId ? tx.select().from(t.files).where(eq(t.files.id, app.transcriptFileId)) : Promise.resolve([]),
  ]);
  return { app, department: dep[0]!, fields, criteria, myScores: scores, myNote: notes[0]?.body ?? "", github: github[0] ?? null, history, invitation: invitation[0] ?? null, transcript: file[0] ?? null };
}
