import { db } from "@/db/client";
import { can } from "@/lib/command";
import { notFound } from "@/lib/errors";
import { route } from "@/lib/http";
import { listPosts } from "@/modules/media/queries";
import { getEvent } from "@/modules/shared";

/** Canlı duvar akışı: üye olmayan yalnızca herkese açık paylaşımları alır. */
export const GET = route<{ eventId: string }>(async (_req, { eventId }, user) => {
  const event = await getEvent(db, eventId);
  const member = await can(db, user, eventId, "event.view");
  if (event.status === "draft" && !member) throw notFound("Etkinlik");
  const { posts } = await listPosts(db, { eventId, publicOnly: !member, pageSize: 24 });
  return Response.json({ posts: posts.map((p) => ({ id: p.id, kind: p.kind, fileId: p.fileId, caption: p.caption, author: p.author, likes: p.likes, tags: p.tags })) }, { headers: { "cache-control": "no-store" } });
});
