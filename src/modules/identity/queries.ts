import { and, asc, count, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { db, t } from "@/db/client";

export const profileOf = async (userId: string) => (await db.select().from(t.users).where(eq(t.users.id, userId)))[0]!;
export const sessionsOf = (userId: string) => db.select({ id: t.sessions.id, userAgent: t.sessions.userAgent, lastSeenAt: t.sessions.lastSeenAt, createdAt: t.sessions.createdAt }).from(t.sessions).where(eq(t.sessions.userId, userId)).orderBy(desc(t.sessions.lastSeenAt));
export const unreadCount = async (userId: string) => (await db.select({ n: count() }).from(t.notifications).where(and(eq(t.notifications.userId, userId), isNull(t.notifications.readAt))))[0]!.n;
export const notificationsOf = (userId: string) => db.select().from(t.notifications).where(eq(t.notifications.userId, userId)).orderBy(desc(t.notifications.createdAt)).limit(100);
export const certificatesOf = (userId: string) => db.select().from(t.certificates).where(eq(t.certificates.userId, userId)).orderBy(desc(t.certificates.issuedAt));

/** Kişinin üye olduğu ve başvurduğu etkinlikler */
export async function myEvents(userId: string) {
  const [memberships, applications] = await Promise.all([
    db.select({ event: t.events, theme: t.eventThemes, role: t.eventMembers.role }).from(t.eventMembers).innerJoin(t.events, eq(t.events.id, t.eventMembers.eventId)).innerJoin(t.eventThemes, eq(t.eventThemes.eventId, t.events.id))
      .where(and(eq(t.eventMembers.userId, userId), eq(t.eventMembers.isActive, true))).orderBy(desc(t.events.year), desc(t.events.createdAt)),
    db.select({ event: t.events, status: t.applications.status, invitation: t.invitations.status }).from(t.applications).innerJoin(t.events, eq(t.events.id, t.applications.eventId)).leftJoin(t.invitations, eq(t.invitations.applicationId, t.applications.id))
      .where(eq(t.applications.userId, userId)).orderBy(desc(t.applications.createdAt)),
  ]);
  const events = [...new Map(memberships.map((m) => [m.event.id, m])).values()].map((m) => ({ ...m, roles: memberships.filter((x) => x.event.id === m.event.id).map((x) => x.role) }));
  return { events, applications };
}

export async function listUsers(q: string, page: number, size = 30) {
  const like = `%${q.trim().replace(/[%_\\]/g, "\\$&")}%`;
  const where = q.trim() ? or(ilike(t.users.name, like), ilike(t.users.email, like)) : undefined;
  const [rows, [n]] = await Promise.all([
    db.select({ id: t.users.id, name: t.users.name, email: t.users.email, isAdmin: t.users.isAdmin, isActive: t.users.isActive, anonymizedAt: t.users.anonymizedAt, createdAt: t.users.createdAt }).from(t.users).where(where).orderBy(asc(t.users.name)).limit(size).offset((page - 1) * size),
    db.select({ n: count() }).from(t.users).where(where),
  ]);
  return { rows, count: n!.n };
}
export const facultyList = async (activeOnly = false) => {
  const [faculties, departments] = await Promise.all([db.select().from(t.faculties).orderBy(asc(t.faculties.name)), db.select().from(t.departments).where(activeOnly ? eq(t.departments.isActive, true) : undefined).orderBy(asc(t.departments.name))]);
  return faculties.map((f) => ({ ...f, departments: departments.filter((d) => d.facultyId === f.id) }));
};
