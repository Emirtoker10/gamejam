import { and, count, desc, eq, ilike, ne, or } from "drizzle-orm";
import { db, t } from "@/db/client";

export async function publishedGames(q: string, page: number, size = 24) {
  const like = `%${q.trim().replace(/[%_\\]/g, "\\$&")}%`;
  const where = and(eq(t.games.status, "published"), ne(t.events.status, "draft"), eq(t.events.isListed, true), q.trim() ? or(ilike(t.games.title, like), ilike(t.games.genre, like)) : undefined);
  const [rows, [n]] = await Promise.all([
    db.select({ id: t.games.id, slug: t.games.slug, title: t.games.title, genre: t.games.genre, cover: t.games.coverFileId, event: t.events.slug, eventName: t.events.name, ground: t.eventThemes.ground, accent: t.eventThemes.accent, thread: t.eventThemes.thread }).from(t.games)
      .innerJoin(t.events, eq(t.events.id, t.games.eventId)).innerJoin(t.eventThemes, eq(t.eventThemes.eventId, t.events.id)).where(where).orderBy(desc(t.events.year), desc(t.games.publishedAt)).limit(size).offset((page - 1) * size),
    db.select({ n: count() }).from(t.games).innerJoin(t.events, eq(t.events.id, t.games.eventId)).where(where),
  ]);
  return { rows, count: n!.n, size };
}
