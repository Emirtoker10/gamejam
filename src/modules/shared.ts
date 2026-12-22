import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { t, type Exec } from "@/db/client";
import { notFound } from "@/lib/errors";

/** Kaynak → etkinlik çözücüleri. Yetki daima bunların döndürdüğü etkinlik üzerinden denetlenir. */
type WithEvent = typeof t.applications | typeof t.trainings | typeof t.teams | typeof t.games | typeof t.criteria | typeof t.faqs
  | typeof t.sponsors | typeof t.awards | typeof t.posts | typeof t.announcements | typeof t.certificates | typeof t.earnings
  | typeof t.budgetEntries | typeof t.equipment | typeof t.workspaces | typeof t.meals | typeof t.orgTasks | typeof t.teamRuns
  | typeof t.formFields | typeof t.feeRates | typeof t.emails | typeof t.albums;

const from = <K extends string>(table: WithEvent, key: K, label: string) =>
  async (tx: Exec, input: Record<K, string>) => {
    const [row] = await tx.select({ eventId: table.eventId }).from(table).where(eq(table.id, input[key]));
    if (!row?.eventId) throw notFound(label);
    return row.eventId;
  };

export const byEvent = async (tx: Exec, input: { eventId: string }) => {
  const [row] = await tx.select({ id: t.events.id }).from(t.events).where(eq(t.events.id, input.eventId));
  if (!row) throw notFound("Etkinlik");
  return row.id;
};
export const byApplication = from(t.applications, "applicationId", "Başvuru");
export const byTraining = from(t.trainings, "trainingId", "Eğitim");
export const byTeam = from(t.teams, "teamId", "Takım");
export const byGame = from(t.games, "gameId", "Oyun");
export const byPost = from(t.posts, "postId", "Paylaşım");
export const byEarning = from(t.earnings, "earningId", "Hakediş");
export const byRun = from(t.teamRuns, "runId", "Çekiliş");
export const byAward = from(t.awards, "awardId", "Ödül");
export const byCertificate = from(t.certificates, "certificateId", "Belge");
export const byEmail = from(t.emails, "emailId", "E-posta");
export const byRow = (table: WithEvent) => from(table, "id", "Kayıt");

const nested = <K extends string>(key: K, label: string, find: (tx: Exec, id: string) => Promise<{ eventId: string }[]>) =>
  async (tx: Exec, input: Record<K, string>) => {
    const [row] = await find(tx, input[key]);
    if (!row) throw notFound(label);
    return row.eventId;
  };
export const bySession = nested("sessionId", "Yoklama oturumu", (tx, id) => tx.select({ eventId: t.trainings.eventId })
  .from(t.attendanceSessions).innerJoin(t.trainings, eq(t.trainings.id, t.attendanceSessions.trainingId)).where(eq(t.attendanceSessions.id, id)));
export const byQuestion = nested("questionId", "Soru", (tx, id) => tx.select({ eventId: t.trainings.eventId })
  .from(t.questions).innerJoin(t.trainings, eq(t.trainings.id, t.questions.trainingId)).where(eq(t.questions.id, id)));
export const byMaterial = nested("materialId", "Materyal", (tx, id) => tx.select({ eventId: t.trainings.eventId })
  .from(t.materials).innerJoin(t.trainings, eq(t.trainings.id, t.materials.trainingId)).where(eq(t.materials.id, id)));
export const byTask = nested("taskId", "Görev", (tx, id) => tx.select({ eventId: t.teams.eventId })
  .from(t.teamTasks).innerJoin(t.teams, eq(t.teams.id, t.teamTasks.teamId)).where(eq(t.teamTasks.id, id)));
export const bySupport = nested("supportId", "Destek talebi", (tx, id) => tx.select({ eventId: t.teams.eventId })
  .from(t.supportRequests).innerJoin(t.teams, eq(t.teams.id, t.supportRequests.teamId)).where(eq(t.supportRequests.id, id)));
export const byVersion = nested("versionId", "Sürüm", (tx, id) => tx.select({ eventId: t.games.eventId })
  .from(t.gameVersions).innerJoin(t.games, eq(t.games.id, t.gameVersions.gameId)).where(eq(t.gameVersions.id, id)));
export const byReview = nested("reviewId", "Değerlendirme", (tx, id) => tx.select({ eventId: t.games.eventId })
  .from(t.juryReviews).innerJoin(t.games, eq(t.games.id, t.juryReviews.gameId)).where(eq(t.juryReviews.id, id)));
export const byComment = nested("commentId", "Yorum", (tx, id) => tx.select({ eventId: t.posts.eventId })
  .from(t.comments).innerJoin(t.posts, eq(t.posts.id, t.comments.postId)).where(eq(t.comments.id, id)));
export const byInvitation = nested("invitationId", "Davet", (tx, id) => tx.select({ eventId: t.applications.eventId })
  .from(t.invitations).innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId)).where(eq(t.invitations.id, id)));

/** Satır düzenleyicisi formları diziyi JSON metni olarak gönderir. */
export const jsonOf = <S extends z.ZodType>(schema: S) => z.preprocess((v) => {
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return undefined; }
}, schema);

export async function getEvent(tx: Exec, eventId: string, lock = false) {
  const q = tx.select().from(t.events).where(eq(t.events.id, eventId));
  const [event] = lock ? await q.for("update") : await q;
  if (!event) throw notFound("Etkinlik");
  return event;
}

export async function notify(tx: Exec, userIds: string[], n: { eventId?: string | null; title: string; body?: string; link?: string; dedupeKey?: string }) {
  const unique = [...new Set(userIds)];
  if (!unique.length) return;
  await tx.insert(t.notifications).values(unique.map((userId) => ({
    userId, eventId: n.eventId ?? null, title: n.title, body: n.body ?? "", link: n.link ?? null, dedupeKey: n.dedupeKey ?? null,
  }))).onConflictDoNothing();
}

type Role = "organizer" | "instructor" | "assistant" | "jury" | "participant";
export async function membersOf(tx: Exec, eventId: string, roles: Role[]) {
  if (!roles.length) return [];
  return tx.selectDistinct({ id: t.users.id, name: t.users.name, email: t.users.email }).from(t.eventMembers)
    .innerJoin(t.users, eq(t.users.id, t.eventMembers.userId))
    .where(and(eq(t.eventMembers.eventId, eventId), inArray(t.eventMembers.role, roles), eq(t.eventMembers.isActive, true), eq(t.users.isActive, true)));
}

export const enqueue = (tx: Exec, type: string, payload: Record<string, string>, runAt = new Date()) => tx.insert(t.jobs).values({ type, payload, runAt });
