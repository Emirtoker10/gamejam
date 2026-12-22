import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { t, type Exec, ref } from "@/db/client";
import { trDate } from "@/lib/input";

export type PostFilters = { eventId?: string; albumId?: string; day?: string; publicOnly: boolean; viewerId?: string | null; includeHidden?: boolean; page?: number; pageSize?: number };

export async function listPosts(tx: Exec, f: PostFilters) {
  const size = f.pageSize ?? 24;
  const day = f.day && /^\d{4}-\d{2}-\d{2}$/.test(f.day) ? trDate(`${f.day}T00:00`) : null;
  const where = and(
    f.eventId ? eq(t.posts.eventId, f.eventId) : undefined, f.albumId ? eq(t.posts.albumId, f.albumId) : undefined,
    day ? and(gte(t.posts.createdAt, day), lt(t.posts.createdAt, new Date(+day + 86_400_000))) : undefined,
    f.publicOnly ? eq(t.posts.visibility, "public") : undefined, f.includeHidden ? undefined : eq(t.posts.isHidden, false),
  );
  const rows = await tx.select({
    id: t.posts.id, eventId: t.posts.eventId, caption: t.posts.caption, kind: t.posts.kind, fileId: t.posts.fileId, thumbFileId: t.posts.thumbFileId, visibility: t.posts.visibility, isHidden: t.posts.isHidden,
    createdAt: t.posts.createdAt, authorId: t.posts.authorId, author: t.users.name, album: t.albums.title, width: t.files.width, height: t.files.height,
    likes: sql<number>`(select count(*)::int from likes l where l.post_id = ${ref(t.posts.id)})`,
    liked: f.viewerId ? sql<boolean>`exists (select 1 from likes l where l.post_id = ${ref(t.posts.id)} and l.user_id = ${f.viewerId})` : sql<boolean>`false`,
    openReports: sql<number>`(select count(*)::int from reports r where r.post_id = ${ref(t.posts.id)} and r.resolved_at is null)`,
    tags: sql<string[]>`coalesce((select json_agg(coalesce(u.name, tm.name)) from post_tags pt left join users u on u.id = pt.user_id left join teams tm on tm.id = pt.team_id where pt.post_id = ${ref(t.posts.id)}), '[]'::json)`,
  }).from(t.posts).innerJoin(t.users, eq(t.users.id, t.posts.authorId)).innerJoin(t.files, eq(t.files.id, t.posts.fileId)).leftJoin(t.albums, eq(t.albums.id, t.posts.albumId))
    .where(where).orderBy(desc(t.posts.createdAt)).limit(size + 1).offset(((f.page ?? 1) - 1) * size);
  const page = rows.slice(0, size);
  const comments = page.length ? await tx.select({ id: t.comments.id, postId: t.comments.postId, body: t.comments.body, author: t.users.name }).from(t.comments).innerJoin(t.users, eq(t.users.id, t.comments.authorId))
    .where(and(inArray(t.comments.postId, page.map((p) => p.id)), eq(t.comments.isHidden, false))).orderBy(t.comments.createdAt) : [];
  return { posts: page.map((p) => ({ ...p, comments: comments.filter((c) => c.postId === p.id) })), hasMore: rows.length > size };
}
export type PostRow = Awaited<ReturnType<typeof listPosts>>["posts"][number];
