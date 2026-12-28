import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db, t, ref } from "@/db/client";
import { cached } from "@/lib/cache";
import { makeSprite, type Sprite } from "../teams/sprite";
import { eventStats, type EventStats } from "./archive";

export type EventRow = typeof t.events.$inferSelect;
export type ThemeRow = typeof t.eventThemes.$inferSelect;

export async function eventBySlug(slug: string) {
  const [row] = await db.select().from(t.events).innerJoin(t.eventThemes, eq(t.eventThemes.eventId, t.events.id)).where(eq(t.events.slug, slug));
  return row ? { event: row.events, theme: row.event_themes } : null;
}

export async function publicEvents(f: { q?: string; year?: string; archived?: boolean } = {}) {
  const q = f.q?.trim().replace(/[%_\\]/g, "\\$&");
  return db.select({
    id: t.events.id, slug: t.events.slug, name: t.events.name, year: t.events.year, tagline: t.events.tagline, location: t.events.location, status: t.events.status,
    applyOpensAt: t.events.applyOpensAt, applyClosesAt: t.events.applyClosesAt, campStartsAt: t.events.campStartsAt, campEndsAt: t.events.campEndsAt, jamStartsAt: t.events.jamStartsAt, jamEndsAt: t.events.jamEndsAt, juryDueAt: t.events.juryDueAt, resultsAt: t.events.resultsAt,
    ground: t.eventThemes.ground, accent: t.eventThemes.accent, thread: t.eventThemes.thread, font: t.eventThemes.font,
    games: sql<number>`(select count(*)::int from games g where g.event_id = ${ref(t.events.id)} and g.status = 'published')`,
  }).from(t.events).innerJoin(t.eventThemes, eq(t.eventThemes.eventId, t.events.id)).where(and(
    eq(t.events.isListed, true), f.archived ? eq(t.events.status, "archived") : eq(t.events.status, "published"),
    q ? or(ilike(t.events.name, `%${q}%`), ilike(t.events.tagline, `%${q}%`), sql`exists (select 1 from games g where g.event_id = ${ref(t.events.id)} and g.status = 'published' and g.title ilike ${`%${q}%`})`) : undefined,
    f.year && /^\d{4}$/.test(f.year) ? eq(t.events.year, Number(f.year)) : undefined,
  )).orderBy(desc(t.events.year), desc(t.events.createdAt));
}
export type PublicEvent = Awaited<ReturnType<typeof publicEvents>>[number];
export const archiveYears = async () => (await db.selectDistinct({ year: t.events.year }).from(t.events).where(and(eq(t.events.status, "archived"), eq(t.events.isListed, true))).orderBy(desc(t.events.year))).map((r) => r.year);

/** Ana sayfada öne çıkan etkinliğin özeti; program yalnızca etkinlik onu herkese açtıysa gelir. */
export async function eventBrief(eventId: string) {
  const [[event], trainings, faqs] = await Promise.all([
    db.select({ quotaProgrammer: t.events.quotaProgrammer, quotaDesigner: t.events.quotaDesigner, config: t.events.config }).from(t.events).where(eq(t.events.id, eventId)),
    db.select({ id: t.trainings.id, title: t.trainings.title, description: t.trainings.description, minutes: t.trainings.plannedMinutes }).from(t.trainings).where(eq(t.trainings.eventId, eventId)).orderBy(asc(t.trainings.startsAt)).limit(8),
    db.select({ id: t.faqs.id, question: t.faqs.question, answer: t.faqs.answer }).from(t.faqs).where(eq(t.faqs.eventId, eventId)).orderBy(asc(t.faqs.position)).limit(6),
  ]);
  return { quotaProgrammer: event!.quotaProgrammer, quotaDesigner: event!.quotaDesigner, trainings: event!.config.visibility.schedule ? trainings : [], faqs };
}

const SORT_ROLE = ["organizer", "instructor", "assistant", "jury"] as const;

/**
 * Genel etkinlik sayfasının verisi. Yalnızca yayınlanabilir alanlar seçilir: e-posta, telefon, öğrenci no, not ve ücret bu sorgulara hiç girmez.
 * Kısa süreli önbellek, yoğun duyuru anlarında aynı sorguların tekrarlanmasını önler.
 */
export const publicEventData = (event: EventRow, theme: ThemeRow) => cached(`event:${event.id}`, 15_000, async () => {
  const eventId = event.id;
  const [people, trainings, teams, faqs, sponsors, games, results, awards, posts, announcements, secret] = await Promise.all([
    db.select({ id: t.users.id, name: t.users.name, title: t.users.title, avatar: t.users.avatarFileId, role: t.eventMembers.role }).from(t.eventMembers).innerJoin(t.users, eq(t.users.id, t.eventMembers.userId))
      .where(and(eq(t.eventMembers.eventId, eventId), eq(t.eventMembers.isActive, true), inArray(t.eventMembers.role, [...SORT_ROLE]))).orderBy(asc(t.eventMembers.role), asc(t.users.name)),
    db.select({ id: t.trainings.id, title: t.trainings.title, description: t.trainings.description, startsAt: t.trainings.startsAt, location: t.trainings.location, minutes: t.trainings.plannedMinutes,
      staff: sql<string[]>`coalesce((select json_agg(u.name order by s.role desc, u.name) from training_staff s join users u on u.id = s.user_id where s.training_id = ${ref(t.trainings.id)}), '[]'::json)` }).from(t.trainings).where(eq(t.trainings.eventId, eventId)).orderBy(asc(t.trainings.startsAt)),
    db.select({ id: t.teams.id, name: t.teams.name, slug: t.teams.slug, about: t.teams.about, logo: t.teams.logoFileId,
      members: sql<string[]>`coalesce((select json_agg(u.name order by u.name) from team_members m join users u on u.id = m.user_id where m.team_id = ${ref(t.teams.id)} and m.left_at is null), '[]'::json)` }).from(t.teams).where(eq(t.teams.eventId, eventId)).orderBy(asc(t.teams.name)),
    db.select().from(t.faqs).where(eq(t.faqs.eventId, eventId)).orderBy(asc(t.faqs.position)),
    db.select({ id: t.sponsors.id, name: t.sponsors.name, url: t.sponsors.url, tier: t.sponsors.tier, logo: t.sponsors.logoFileId }).from(t.sponsors).where(eq(t.sponsors.eventId, eventId)).orderBy(asc(t.sponsors.tier), asc(t.sponsors.name)),
    db.select({ id: t.games.id, slug: t.games.slug, title: t.games.title, genre: t.games.genre, cover: t.games.coverFileId, team: t.teams.name, teamId: t.teams.id }).from(t.games).innerJoin(t.teams, eq(t.teams.id, t.games.teamId)).where(and(eq(t.games.eventId, eventId), eq(t.games.status, "published"))).orderBy(asc(t.games.title)),
    db.select().from(t.results).where(and(eq(t.results.eventId, eventId), isNotNull(t.results.announcedAt))),
    db.select({ id: t.awards.id, name: t.awards.name, prize: t.awards.prize, gameId: t.awards.winnerGameId }).from(t.awards).where(eq(t.awards.eventId, eventId)).orderBy(asc(t.awards.position)),
    db.select({ id: t.posts.id, fileId: t.posts.fileId, thumb: t.posts.thumbFileId, kind: t.posts.kind, caption: t.posts.caption }).from(t.posts).where(and(eq(t.posts.eventId, eventId), eq(t.posts.visibility, "public"), eq(t.posts.isHidden, false))).orderBy(desc(t.posts.createdAt)).limit(12),
    db.select({ id: t.announcements.id, title: t.announcements.title, body: t.announcements.body, publishedAt: t.announcements.publishedAt }).from(t.announcements).where(and(eq(t.announcements.eventId, eventId), eq(t.announcements.isPublic, true), isNotNull(t.announcements.publishedAt))).orderBy(desc(t.announcements.publishedAt)).limit(5),
    db.select().from(t.eventSecrets).where(eq(t.eventSecrets.eventId, eventId)),
  ]);
  const s = secret[0], announced = results[0] ?? null;
  const showTeams = event.config.visibility.teams || event.status === "archived";
  return {
    people, trainings: event.config.visibility.schedule || event.status === "archived" ? trainings : [], teams: showTeams ? teams : [], faqs, sponsors, games, posts, announcements,
    ranking: announced?.ranking ?? null, awards: announced ? awards : awards.map((a) => ({ ...a, gameId: null })),
    jamTheme: s && s.revealAt <= new Date() ? { theme: s.jamTheme, note: s.jamThemeNote } : null,
    sprites: await teamSprites(eventId, theme), stats: (event.archiveSnapshot?.stats as EventStats | undefined) ?? (event.status === "archived" ? await eventStats(db, eventId) : null),
  };
});
export type PublicData = Awaited<ReturnType<typeof publicEventData>>;

/** Takım karakterleri. Girdilerin kendisi değil, yalnızca onlardan türeyen çizim dışarı verilir. */
export async function teamSprites(eventId: string, theme: Pick<ThemeRow, "ground" | "accent" | "thread">): Promise<{ teamId: string; name: string; sprite: Sprite }[]> {
  const rows = await db.select({ teamId: t.teams.id, name: t.teams.name, values: t.creativeInputs.values }).from(t.teams)
    .leftJoin(t.teamMembers, and(eq(t.teamMembers.teamId, t.teams.id), isNull(t.teamMembers.leftAt))).leftJoin(t.creativeInputs, and(eq(t.creativeInputs.userId, t.teamMembers.userId), eq(t.creativeInputs.eventId, t.teams.eventId)))
    .where(eq(t.teams.eventId, eventId)).orderBy(asc(t.teams.name), asc(t.teamMembers.userId));
  return [...new Set(rows.map((r) => r.teamId))].map((teamId) => {
    const mine = rows.filter((r) => r.teamId === teamId), all = mine.flatMap((r) => Object.values(r.values ?? {}).flat());
    const colors = all.filter((v) => /^#[0-9a-f]{6}$/.test(v));
    return { teamId, name: mine[0]!.name, sprite: makeSprite(all.join("|") || teamId, colors.length ? colors : [theme.accent, theme.thread], theme.ground) };
  });
}

export async function publicGame(eventId: string, slug: string) {
  const [row] = await db.select().from(t.games).innerJoin(t.teams, eq(t.teams.id, t.games.teamId)).where(and(eq(t.games.eventId, eventId), eq(t.games.slug, slug), eq(t.games.status, "published")));
  if (!row) return null;
  const [members, shots] = await Promise.all([
    db.select({ name: t.users.name, duty: t.teamMembers.duty, category: t.teamMembers.category }).from(t.teamMembers).innerJoin(t.users, eq(t.users.id, t.teamMembers.userId)).where(and(eq(t.teamMembers.teamId, row.teams.id), isNull(t.teamMembers.leftAt))).orderBy(asc(t.users.name)),
    db.select().from(t.gameScreenshots).where(eq(t.gameScreenshots.gameId, row.games.id)),
  ]);
  return { game: row.games, team: row.teams, members, shots: shots.map((s) => s.fileId) };
}

/* ── Yönetim ── */
export const manageData = async (eventId: string) => {
  const [members, fields, criteria, faqs, emailTemplates, certTemplates] = await Promise.all([
    db.select({ userId: t.users.id, name: t.users.name, email: t.users.email, role: t.eventMembers.role, category: t.eventMembers.category, isActive: t.eventMembers.isActive }).from(t.eventMembers).innerJoin(t.users, eq(t.users.id, t.eventMembers.userId)).where(eq(t.eventMembers.eventId, eventId)).orderBy(asc(t.eventMembers.role), asc(t.users.name)),
    db.select().from(t.formFields).where(eq(t.formFields.eventId, eventId)).orderBy(asc(t.formFields.position)),
    db.select().from(t.criteria).where(eq(t.criteria.eventId, eventId)).orderBy(asc(t.criteria.position)),
    db.select().from(t.faqs).where(eq(t.faqs.eventId, eventId)).orderBy(asc(t.faqs.position)),
    db.select().from(t.emailTemplates).where(eq(t.emailTemplates.eventId, eventId)),
    db.select().from(t.certificateTemplates).where(eq(t.certificateTemplates.eventId, eventId)),
  ]);
  return { members, fields, criteria, faqs, emailTemplates, certTemplates };
};
export const allEvents = () => db.select({ id: t.events.id, slug: t.events.slug, name: t.events.name, year: t.events.year, status: t.events.status }).from(t.events).orderBy(desc(t.events.year), desc(t.events.createdAt));
