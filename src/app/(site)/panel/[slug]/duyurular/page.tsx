import { Empty, PageHead } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { announcementsFor } from "@/modules/comms/queries";
export const metadata = { title: "Duyurular" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { event, roles, user } = await eventPage((await params).slug, "event.view"), rows = (await announcementsFor(event.id, roles, user.isAdmin)).filter((a) => a.publishedAt); return <><PageHead title="Duyurular" />{rows.length ? <ul className="list card">{rows.map((a) => <li key={a.id} className="stack tight"><h2>{a.title}</h2><p className="pre prose">{a.body}</p><p className="soft small">{fmtDateTime(a.publishedAt)}</p></li>)}</ul> : <Empty>Duyuru yok.</Empty>}</>; }
