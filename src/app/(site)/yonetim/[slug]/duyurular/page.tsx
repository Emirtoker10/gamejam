import { Area, Check, Checks, CommandForm, Field } from "@/components/client/form";
import { Action, Empty, PageHead } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { EVENT_ROLES, ROLE_LABELS, type EventRole } from "@/lib/permissions";
import { announcementsFor } from "@/modules/comms/queries";
export const metadata = { title: "Duyurular" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event: e, roles, locked } = await eventPage((await params).slug, "event.manage"), rows = await announcementsFor(e.id, roles, true);
  return <div className="stack loose"><PageHead title="Duyurular" />{!locked && <section className="card"><h2>Yeni duyuru</h2><CommandForm command="announcements.save" values={{ eventId: e.id }} submit="Duyuruyu kaydet" reset><Field name="title" label="Başlık" required /><Area name="body" label="Metin" required /><Checks name="audience" legend="Kimlere?" options={EVENT_ROLES.map((r) => [r, ROLE_LABELS[r]])} selected={["participant"]} /><Check name="isPublic" label="Etkinliğin genel sayfasında da göster" /><Check name="sendEmail" label="E-posta da gönder" /><Field name="publishAt" label="Yayın zamanı" type="datetime-local" hint="Boş bırakılırsa hemen yayınlanır" /></CommandForm></section>}
    {rows.length ? <ul className="list card">{rows.map((a) => <li key={a.id} className="row between top"><div className="stack tight"><p className="strong">{a.title}</p><p className="pre">{a.body}</p><p className="soft small">{a.publishedAt ? fmtDateTime(a.publishedAt) : `${fmtDateTime(a.publishAt)} için planlandı`}. {[...a.audience.map((r) => ROLE_LABELS[r as EventRole]), a.isPublic && "Herkese açık", a.sendEmail && "E-postayla"].filter(Boolean).join(", ")}</p></div>{!locked && <Action command="announcements.delete" values={{ id: a.id }} variant="danger" confirm={`“${a.title}” silinecek.`}>Sil</Action>}</li>)}</ul> : <Empty>Duyuru yok.</Empty>}</div>;
}
