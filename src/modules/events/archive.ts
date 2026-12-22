import { sql } from "drizzle-orm";
import type { Exec } from "@/db/client";

export type EventStats = {
  applications: number; accepted: number; participants: number; programmers: number; designers: number; teams: number; games: number;
  trainings: number; trainingMinutes: number; votes: number; posts: number; attendanceRate: number | null; returning: number;
};

/** Kişisel veri içermeyen sayısal özet. Arşivlenirken etkinlik satırına yazılır; transkriptler silinse de istatistik kalır. */
export async function eventStats(tx: Exec, eventId: string): Promise<EventStats> {
  const { rows } = await tx.execute<Record<string, string | null>>(sql`select
    (select count(*) from applications where event_id = ${eventId} and status <> 'withdrawn') as applications,
    (select count(*) from applications where event_id = ${eventId} and status = 'accepted') as accepted,
    (select count(*) from event_members where event_id = ${eventId} and role = 'participant' and is_active) as participants,
    (select count(*) from event_members where event_id = ${eventId} and role = 'participant' and is_active and category = 'programmer') as programmers,
    (select count(*) from event_members where event_id = ${eventId} and role = 'participant' and is_active and category = 'designer') as designers,
    (select count(*) from teams where event_id = ${eventId}) as teams,
    (select count(*) from games where event_id = ${eventId} and status = 'published') as games,
    (select count(*) from trainings where event_id = ${eventId}) as trainings,
    (select coalesce(sum(coalesce(actual_minutes, planned_minutes)), 0) from trainings where event_id = ${eventId}) as "trainingMinutes",
    (select count(*) from votes where event_id = ${eventId}) as votes,
    (select count(*) from posts where event_id = ${eventId} and not is_hidden) as posts,
    (select count(*) from applications a where a.event_id = ${eventId} and exists (select 1 from applications p where p.student_no = a.student_no and p.event_id <> a.event_id and p.created_at < a.created_at)) as returning,
    (select avg(case when a.status in ('present','late') then 100 else 0 end) from attendance a join attendance_sessions s on s.id = a.session_id join trainings tr on tr.id = s.training_id where tr.event_id = ${eventId}) as "attendanceRate"`);
  return Object.fromEntries(Object.entries(rows[0]!).map(([k, v]) => [k, v === null ? null : Math.round(Number(v) * 10) / 10])) as EventStats;
}

export const buildSnapshot = async (tx: Exec, eventId: string): Promise<Record<string, unknown>> => ({ stats: await eventStats(tx, eventId), takenAt: new Date().toISOString() });
