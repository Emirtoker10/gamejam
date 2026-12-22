import { Media } from "@/components/panel/Media";
import { one, PageHead, pageNo, type Search } from "@/components/ui";
import { eventPage } from "@/lib/guard";
export const metadata = { title: "Medya denetimi" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) { const { slug } = await params, sp = await searchParams, { event, user, locked } = await eventPage(slug, "media.moderate"); return <><PageHead title="Medya denetimi">Bildirilen paylaşımlar burada işaretlenir. Gizlenen paylaşımı üyeler göremez.</PageHead><Media eventId={event.id} slug={slug} viewerId={user.id} locked={locked} moderate album={one(sp.album)} day={one(sp.gun)} page={pageNo(sp.sayfa)} /></>; }
