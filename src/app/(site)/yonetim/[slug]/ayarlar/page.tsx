import { Area, Check, CommandForm, Field } from "@/components/client/form";
import { PageHead } from "@/components/ui";
import { toLocalInput } from "@/lib/format";
import { eventPage } from "@/lib/guard";

export const metadata = { title: "Bilgi ve tarihler" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event: e, locked } = await eventPage((await params).slug, "event.manage");
  const groups: [string, [Extract<keyof typeof e, `${string}At` | "confirmBy">, string][]][] = [["Başvuru", [["applyOpensAt", "Başvuru açılışı"], ["applyClosesAt", "Başvuru kapanışı"], ["confirmBy", "Katılım onayı için son tarih"]]], ["Kamp", [["campStartsAt", "Kamp başlangıcı"], ["campEndsAt", "Kamp bitişi"], ["inputsDueAt", "Yaratıcı girdi son tarihi"]]], ["Game Jam", [["jamStartsAt", "Yarışma başlangıcı"], ["jamEndsAt", "Teslim son tarihi"], ["juryDueAt", "Jüri son tarihi"]]], ["Sonuç", [["votingOpensAt", "Halk oylaması açılışı"], ["votingClosesAt", "Halk oylaması kapanışı"], ["resultsAt", "Sonuçların açıklanması"]]]];
  return <><PageHead title="Bilgi ve tarihler">Etkinliğin aşaması bu tarihlerden kendiliğinden belirlenir. Saatler Türkiye saatidir.</PageHead><fieldset disabled={locked}><CommandForm command="events.update" values={{ eventId: e.id }}>
    <section className="card form"><h2>Tanıtım</h2><div className="cols"><Field name="name" label="Ad" defaultValue={e.name} required /><Field name="year" label="Yıl" type="number" defaultValue={e.year} required /></div><Field name="tagline" label="Kısa tanıtım" defaultValue={e.tagline} maxLength={160} /><Area name="description" label="Açıklama" defaultValue={e.description} rows={6} /><Area name="rules" label="Yarışma kuralları" defaultValue={e.rules} rows={6} /><div className="cols"><Field name="location" label="Yer" defaultValue={e.location} /><Field name="contactEmail" label="İletişim e-postası" type="email" defaultValue={e.contactEmail} /><Field name="contactPhone" label="İletişim telefonu" defaultValue={e.contactPhone} /></div><Check name="isListed" label="Ana sayfada ve arşivde listele" defaultChecked={e.isListed} /></section>
    <section className="card form"><h2>Kontenjan</h2><div className="cols"><Field name="quotaProgrammer" label="Programcı" type="number" min={0} defaultValue={e.quotaProgrammer} required /><Field name="quotaDesigner" label="Tasarımcı" type="number" min={0} defaultValue={e.quotaDesigner} required /></div></section>
    {groups.map(([title, fields]) => <section key={title} className="card form"><h2>{title}</h2><div className="cols">{fields.map(([k, label]) => <Field key={k} name={k} label={label} type="datetime-local" defaultValue={toLocalInput(e[k])} />)}</div></section>)}</CommandForm></fieldset></>;
}
