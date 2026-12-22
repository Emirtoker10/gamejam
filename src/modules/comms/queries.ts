import { and, count, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db, t } from "@/db/client";
import type { EventRole } from "@/lib/permissions";

export const announcementsFor = async (eventId: string, roles: EventRole[], all: boolean) => (await db.select().from(t.announcements).where(and(eq(t.announcements.eventId, eventId), all ? undefined : isNotNull(t.announcements.publishedAt))).orderBy(desc(t.announcements.publishAt)))
  .filter((a) => all || a.isPublic || a.audience.some((r) => (roles as string[]).includes(r)));

/** Gövde ve gizli bağlantı seçilmez; organizatör yalnızca gönderim durumunu görür. */
export async function emailLog(eventId: string, status: string, page: number, size = 30) {
  const where = and(eq(t.emails.eventId, eventId), status ? sql`${t.emails.status}::text = ${status}` : undefined);
  const [rows, [n], totals] = await Promise.all([
    db.select({ id: t.emails.id, to: t.emails.toAddress, subject: t.emails.subject, template: t.emails.template, status: t.emails.status, attempts: t.emails.attempts, lastError: t.emails.lastError, createdAt: t.emails.createdAt, sentAt: t.emails.sentAt }).from(t.emails).where(where).orderBy(desc(t.emails.createdAt)).limit(size).offset((page - 1) * size),
    db.select({ n: count() }).from(t.emails).where(where),
    db.select({ status: t.emails.status, n: count() }).from(t.emails).where(eq(t.emails.eventId, eventId)).groupBy(t.emails.status),
  ]);
  return { rows, count: n!.n, totals };
}
