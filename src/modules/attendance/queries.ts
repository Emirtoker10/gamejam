import { and, asc, eq, lte } from "drizzle-orm";
import { gather, t, type Exec } from "@/db/client";
import { getEvent, membersOf } from "../shared";
import { attendanceRate, standing, type Status } from "./rules";

/** Başlamış oturumlar üzerinden kişi bazında devam oranı ve durumu. */
export async function attendanceReport(tx: Exec, eventId: string, onlyUserId?: string) {
  const event = await getEvent(tx, eventId);
  const people = await membersOf(tx, eventId, ["participant"]);
  const [sessions, marks] = await gather(tx, [
    tx.select({ id: t.attendanceSessions.id, label: t.attendanceSessions.label, startsAt: t.attendanceSessions.startsAt, training: t.trainings.title, trainingId: t.trainings.id })
      .from(t.attendanceSessions).innerJoin(t.trainings, eq(t.trainings.id, t.attendanceSessions.trainingId)).where(and(eq(t.trainings.eventId, eventId), lte(t.attendanceSessions.startsAt, new Date()))).orderBy(asc(t.attendanceSessions.startsAt)),
    tx.select({ sessionId: t.attendance.sessionId, userId: t.attendance.userId, status: t.attendance.status }).from(t.attendance).innerJoin(t.attendanceSessions, eq(t.attendanceSessions.id, t.attendance.sessionId))
      .innerJoin(t.trainings, eq(t.trainings.id, t.attendanceSessions.trainingId)).where(and(eq(t.trainings.eventId, eventId), onlyUserId ? eq(t.attendance.userId, onlyUserId) : undefined)),
  ]);
  const byKey = new Map(marks.map((m) => [`${m.sessionId}:${m.userId}`, m.status as Status]));
  const rows = people.filter((p) => !onlyUserId || p.id === onlyUserId).map((p) => {
    const statuses = sessions.map((s) => byKey.get(`${s.id}:${p.id}`) ?? null);
    const rate = attendanceRate(event.config.attendance, statuses);
    return { userId: p.id, name: p.name, email: p.email, statuses, rate, standing: standing(event.config.attendance, rate) };
  });
  return { sessions, rows, config: event.config.attendance };
}
