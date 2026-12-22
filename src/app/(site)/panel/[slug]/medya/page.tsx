import { Media } from "@/components/panel/Media";
import { one, PageHead, pageNo, type Search } from "@/components/ui";
import { eventPage } from "@/lib/guard";
export const metadata = { title: "Medya" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) { const { slug } = await params, sp = await searchParams, { event, user, locked } = await eventPage(slug, "media.post"); return <><PageHead title="Medya" /><Media eventId={event.id} slug={slug} viewerId={user.id} locked={locked} album={one(sp.album)} day={one(sp.gun)} page={pageNo(sp.sayfa)} /></>; }
