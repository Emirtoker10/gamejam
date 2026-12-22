import type { Metadata } from "next";
import { Wall } from "@/components/client/widgets";
import { db } from "@/db/client";
import { publicPage } from "@/lib/guard";
import { roleCan } from "@/lib/permissions";
import { listPosts } from "@/modules/media/queries";

export const metadata: Metadata = { title: "Canlı duvar" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event, user, roles } = await publicPage((await params).slug);
  const { posts } = await listPosts(db, { eventId: event.id, publicOnly: !roleCan(roles, user?.isAdmin ?? false, "event.view"), pageSize: 24 });
  return <main className="wall" style={{ paddingBlock: 0 }}><header><h1 className="display" style={{ fontSize: "2.6rem" }}>{event.name}</h1></header><Wall eventId={event.id} initial={posts.map((p) => ({ id: p.id, kind: p.kind, fileId: p.fileId, caption: p.caption, author: p.author, likes: p.likes, tags: p.tags }))} /></main>;
}
