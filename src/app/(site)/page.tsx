import Link from "next/link";
import { EventCard, progressOf } from "@/components/event/EventCard";
import { Rug } from "@/components/event/Motif";
import { themeVars } from "@/components/event/theme";
import { Empty } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { cached } from "@/lib/cache";
import { publicEvents } from "@/modules/events/queries";
import { phaseOf } from "@/modules/events/rules";
import { makeMotif } from "@/modules/teams/motif";

export default async function Home() {
  const [live, archive] = await cached("home", 15_000, () => Promise.all([publicEvents(), publicEvents({ archived: true })]));
  const lead = live.find((e) => phaseOf(e) === "apply") ?? live[0];
  const brand = { ground: "#161d3f", accent: "#b3262e", thread: "#ece7db", font: "handjet" };
  const motifs = ["kavram", "renk", "cümle", "oyun", "takım"].map((s, i) => makeMotif(`ilmek-${s}`, i % 2 ? ["#b3262e", "#ece7db", "#3d5fc4"] : ["#ece7db", "#b3262e", "#e2a32b"], brand.ground));
  return <main id="icerik" className="flush">
    <section className="themed hero weave" style={themeVars(brand)} data-font="handjet"><div className="wrap">
      <div className="copy stack loose"><h1 className="display">Her takım bir ilmek atar</h1>
        <p className="lead">Balıkesir Üniversitesi oyun geliştirme kampları ve Game Jam yarışmaları. Başvurunu yap, kampta öğren, takımınla 48 saatte bir oyun doku.</p>
        {lead && <div className="row"><Link className="btn primary" href={phaseOf(lead) === "apply" ? `/basvuru/${lead.slug}` : `/etkinlik/${lead.slug}`}>{phaseOf(lead) === "apply" ? `${lead.name} için başvur` : lead.name}</Link>{phaseOf(lead) === "apply" && <span className="soft">Son gün {fmtDateTime(lead.applyClosesAt)}</span>}</div>}</div>
      <div className="loom"><Rug motifs={motifs} cols={4} rows={5} progress={lead ? progressOf(lead) + 0.3 : 0.6} {...brand} label="Yağcıbedir halılarından esinlenen, tezgâhta yarısı dokunmuş halı" /></div></div></section>
    <div className="wrap stack loose" style={{ paddingTop: "3rem" }}>
      <section className="stack"><h2>Güncel etkinlikler</h2>{live.length ? <div className="grid" style={{ "--min": "26rem" } as React.CSSProperties}>{live.map((e) => <EventCard key={e.id} event={e} />)}</div> : <Empty>Şu an yayında etkinlik yok. Yeni tarihler burada duyurulur.</Empty>}</section>
      {archive.length > 0 && <section className="stack"><div className="row between"><h2>Dokunmuş halılar</h2><Link href="/arsiv">Tüm arşiv</Link></div><div className="grid" style={{ "--min": "26rem" } as React.CSSProperties}>{archive.slice(0, 4).map((e) => <EventCard key={e.id} event={e} />)}</div></section>}
    </div></main>;
}
