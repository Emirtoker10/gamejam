import { CreativeFields } from "@/components/client/creative";
import { CommandForm } from "@/components/client/form";
import { Empty, PageHead } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { inputsOf } from "@/modules/teams/queries";

export const metadata = { title: "Yaratıcı girdilerim" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event: e, theme, user, locked } = await eventPage((await params).slug, "participate"), mine = await inputsOf(e.id, user.id), open = !locked && (!e.inputsDueAt || e.inputsDueAt > new Date());
  return <><PageHead title="Yaratıcı girdilerim">Oyununuzun fikri, takımdaki herkesin girdilerini birleştirerek doğacak. Kendi girdilerini takım kurulana kadar yalnızca sen görürsün.</PageHead>
    {open ? <section className="card stack">{e.inputsDueAt && <p className="soft">Son tarih: {fmtDateTime(e.inputsDueAt)}</p>}<CommandForm command="inputs.save" values={{ eventId: e.id }} submit={mine ? "Güncelle" : "Kaydet"}><CreativeFields fields={e.config.creative.fields} initial={mine?.values ?? {}} ground={theme.ground} /></CommandForm></section>
      : mine ? <section className="card stack">{e.config.creative.fields.map((f) => <div key={f.key}><h3>{f.label}</h3><p className="row">{(mine.values[f.key] ?? []).map((v, i) => f.type === "color" ? <span key={i} className="swatch" style={{ background: v }} title={v} /> : <span key={i}>{v}</span>)}</p></div>)}</section> : <Empty>Girdi süresi doldu.</Empty>}</>;
}
