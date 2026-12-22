import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, t, ref } from "@/db/client";

export async function listTrainings(eventId: string) {
  const [rows, staff] = await Promise.all([
    db.select().from(t.trainings).where(eq(t.trainings.eventId, eventId)).orderBy(asc(t.trainings.startsAt)),
    db.select({ trainingId: t.trainingStaff.trainingId, userId: t.users.id, name: t.users.name, role: t.trainingStaff.role }).from(t.trainingStaff).innerJoin(t.trainings, eq(t.trainings.id, t.trainingStaff.trainingId)).innerJoin(t.users, eq(t.users.id, t.trainingStaff.userId)).where(eq(t.trainings.eventId, eventId)).orderBy(asc(t.users.name)),
  ]);
  return rows.map((r) => ({ ...r, staff: staff.filter((s) => s.trainingId === r.id) }));
}
export type TrainingRow = Awaited<ReturnType<typeof listTrainings>>[number];

export async function trainingDetail(eventId: string, trainingId: string, viewerId: string) {
  const [training] = await db.select().from(t.trainings).where(and(eq(t.trainings.id, trainingId), eq(t.trainings.eventId, eventId)));
  if (!training) return null;
  const [staff, materials, questions, feedback, mine, sessions] = await Promise.all([
    db.select({ userId: t.users.id, name: t.users.name, role: t.trainingStaff.role }).from(t.trainingStaff).innerJoin(t.users, eq(t.users.id, t.trainingStaff.userId)).where(eq(t.trainingStaff.trainingId, trainingId)),
    db.select({ m: t.materials, author: t.users.name, fileName: t.files.name, size: t.files.size }).from(t.materials).leftJoin(t.users, eq(t.users.id, t.materials.authorId)).leftJoin(t.files, eq(t.files.id, t.materials.fileId)).where(eq(t.materials.trainingId, trainingId)).orderBy(asc(t.materials.createdAt)),
    db.select({ q: t.questions, author: t.users.name }).from(t.questions).innerJoin(t.users, eq(t.users.id, t.questions.authorId)).where(eq(t.questions.trainingId, trainingId)).orderBy(desc(t.questions.createdAt)),
    // Yorumlar kişi adı olmadan listelenir.
    db.select({ rating: t.trainingFeedback.rating, comment: t.trainingFeedback.comment }).from(t.trainingFeedback).where(eq(t.trainingFeedback.trainingId, trainingId)).orderBy(sql`random()`),
    db.select().from(t.trainingFeedback).where(and(eq(t.trainingFeedback.trainingId, trainingId), eq(t.trainingFeedback.userId, viewerId))),
    db.select({ id: t.attendanceSessions.id, label: t.attendanceSessions.label, startsAt: t.attendanceSessions.startsAt }).from(t.attendanceSessions).where(eq(t.attendanceSessions.trainingId, trainingId)).orderBy(asc(t.attendanceSessions.startsAt)),
  ]);
  return { training, staff, materials, questions, feedback, myFeedback: mine[0] ?? null, sessions };
}

export async function sessionDetail(eventId: string, sessionId: string) {
  const [row] = await db.select({ s: t.attendanceSessions, title: t.trainings.title, trainingId: t.trainings.id }).from(t.attendanceSessions).innerJoin(t.trainings, eq(t.trainings.id, t.attendanceSessions.trainingId)).where(and(eq(t.attendanceSessions.id, sessionId), eq(t.trainings.eventId, eventId)));
  if (!row) return null;
  const [people, history] = await Promise.all([
    db.select({ userId: t.users.id, name: t.users.name, status: t.attendance.status, method: t.attendance.method, note: t.attendance.note, at: t.attendance.at }).from(t.eventMembers).innerJoin(t.users, eq(t.users.id, t.eventMembers.userId))
      .leftJoin(t.attendance, and(eq(t.attendance.userId, t.users.id), eq(t.attendance.sessionId, sessionId))).where(and(eq(t.eventMembers.eventId, eventId), eq(t.eventMembers.role, "participant"), eq(t.eventMembers.isActive, true))).orderBy(asc(t.users.name)),
    db.select({ h: t.attendanceHistory, name: t.users.name, by: sql<string | null>`(select name from users b where b.id = ${ref(t.attendanceHistory.byId)})` }).from(t.attendanceHistory).innerJoin(t.users, eq(t.users.id, t.attendanceHistory.userId)).where(eq(t.attendanceHistory.sessionId, sessionId)).orderBy(desc(t.attendanceHistory.at)).limit(50),
  ]);
  return { session: row.s, title: row.title, trainingId: row.trainingId, people, history };
}
export const ratesOf = (eventId: string) => db.select({ r: t.feeRates, person: t.users.name, training: t.trainings.title }).from(t.feeRates).leftJoin(t.users, eq(t.users.id, t.feeRates.userId)).leftJoin(t.trainings, eq(t.trainings.id, t.feeRates.trainingId)).where(eq(t.feeRates.eventId, eventId)).orderBy(asc(t.feeRates.role));
