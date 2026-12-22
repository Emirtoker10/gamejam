import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db, t, ref } from "@/db/client";
import { deadlineFor, juryVersions } from "../jam/commands";

/** Jürinin değerlendireceği oyunlar: süresi dolmuş ve teslim edilmiş olanlar, yalnızca kendi durumuyla. */
export async function juryQueue(event: typeof t.events.$inferSelect, jurorId: string) {
  const rows = await db.select({ game: t.games, team: t.teams, review: t.juryReviews }).from(t.games).innerJoin(t.teams, eq(t.teams.id, t.games.teamId))
    .leftJoin(t.juryReviews, and(eq(t.juryReviews.gameId, t.games.id), eq(t.juryReviews.jurorId, jurorId))).where(eq(t.games.eventId, event.id)).orderBy(asc(t.games.title));
  const versions = await juryVersions(db, rows.map((r) => r.game.id));
  return rows.filter((r) => { const end = deadlineFor(event, r.team); return versions.has(r.game.id) && end && end < new Date(); }).map((r) => ({ ...r, version: versions.get(r.game.id)! }));
}
export async function juryGame(event: typeof t.events.$inferSelect, gameId: string, jurorId: string) {
  const row = (await juryQueue(event, jurorId)).find((r) => r.game.id === gameId);
  if (!row) return null;
  const [scores, members, shots] = await Promise.all([
    row.review ? db.select().from(t.juryScores).where(eq(t.juryScores.reviewId, row.review.id)) : Promise.resolve([]),
    db.select({ name: t.users.name, duty: t.teamMembers.duty }).from(t.teamMembers).innerJoin(t.users, eq(t.users.id, t.teamMembers.userId)).where(and(eq(t.teamMembers.teamId, row.team.id), isNull(t.teamMembers.leftAt))),
    db.select().from(t.gameScreenshots).where(eq(t.gameScreenshots.gameId, gameId)),
  ]);
  return { ...row, scores, members, shots: shots.map((s) => s.fileId) };
}
export async function juryProgress(eventId: string) {
  const [jurors, games, reviews, awards, results] = await Promise.all([
    db.select({ id: t.users.id, name: t.users.name }).from(t.eventMembers).innerJoin(t.users, eq(t.users.id, t.eventMembers.userId)).where(and(eq(t.eventMembers.eventId, eventId), eq(t.eventMembers.role, "jury"), eq(t.eventMembers.isActive, true))).orderBy(asc(t.users.name)),
    db.select({ id: t.games.id, title: t.games.title, versions: sql<number>`(select count(*)::int from game_versions v where v.game_id = ${ref(t.games.id)})` }).from(t.games).where(eq(t.games.eventId, eventId)).orderBy(asc(t.games.title)),
    db.select({ id: t.juryReviews.id, gameId: t.juryReviews.gameId, jurorId: t.juryReviews.jurorId, status: t.juryReviews.status }).from(t.juryReviews).innerJoin(t.games, eq(t.games.id, t.juryReviews.gameId)).where(eq(t.games.eventId, eventId)),
    db.select().from(t.awards).where(eq(t.awards.eventId, eventId)).orderBy(asc(t.awards.position)),
    db.select().from(t.results).where(eq(t.results.eventId, eventId)),
  ]);
  return { jurors, games: games.filter((g) => g.versions > 0), reviews, awards, results: results[0] ?? null };
}
/** Takıma, sonuçlar açıklandıktan sonra jüri adı olmadan geri bildirim. */
export const feedbackForGame = (gameId: string) => db.select({ feedback: t.juryReviews.feedback }).from(t.juryReviews).innerJoin(t.games, eq(t.games.id, t.juryReviews.gameId)).innerJoin(t.results, and(eq(t.results.eventId, t.games.eventId), sql`${t.results.announcedAt} is not null`)).where(and(eq(t.juryReviews.gameId, gameId), eq(t.juryReviews.status, "submitted")));
export const myVote = async (eventId: string, userId: string) => (await db.select().from(t.votes).where(and(eq(t.votes.eventId, eventId), eq(t.votes.userId, userId))))[0]?.gameId ?? null;
