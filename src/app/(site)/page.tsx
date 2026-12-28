import Link from "next/link";
import { CampScene } from "@/components/event/CampScene";
import { EventCard } from "@/components/event/EventCard";
import { Sprite } from "@/components/event/Sprite";
import { Empty } from "@/components/ui";
import { cached } from "@/lib/cache";
import { fmtDateTime, fmtDayMonth, fmtHours } from "@/lib/format";
import { eventBrief, publicEvents, type PublicEvent } from "@/modules/events/queries";
import { phaseOf } from "@/modules/events/rules";
import { publishedGames } from "@/modules/jam/queries";
import { makeSprite } from "@/modules/teams/sprite";

/** Öne çıkan etkinlik: başvurusu açık olan, yoksa en yenisi. */
const load = () => cached("home", 15_000, async () => {
  const [live, archive, games] = await Promise.all([publicEvents(), publicEvents({ archived: true }), publishedGames("", 1, 4)]);
  const lead = live.find((e) => phaseOf(e) === "apply") ?? live[0];
  return { live, archive, games: games.rows, lead, brief: lead ? await eventBrief(lead.id) : null };
});

const range = (from: Date | null, to: Date | null) => [from, to].filter(Boolean).map(fmtDayMonth).join(" – ");
const steps = (e: PublicEvent) => ([
  [fmtDayMonth(e.applyClosesAt), "Başvuru biter", "Formunu son güne kadar güncelleyebilirsin.", e.applyClosesAt],
  [range(e.campStartsAt, e.campEndsAt), "Kamp", "Kod, tasarım, çizim ve ses. Sıfırdan başlar.", e.campStartsAt],
  [range(e.jamStartsAt, e.jamEndsAt), "Game Jam", "Tema açılır, takımlar oyununu yapar.", e.jamStartsAt],
  [fmtDayMonth(e.resultsAt), "Sonuçlar", "Jüri ve halk oylaması birlikte açıklanır.", e.resultsAt],
] as const).filter((s) => s[3]);

export default async function Home() {
  const { live, archive, games, lead, brief } = await load(), open = lead && phaseOf(lead) === "apply";
  return <main id="icerik" className="flush home">
    <section className="camphero"><CampScene /><div className="wrap"><div className="copy">
      <h1 className="display">Bir fikirle gel, bir oyunla dön</h1>
      <p>Oyun geliştirme kampı, ardından 48 saatlik Game Jam. Balıkesir Üniversitesi’nde, ücretsiz.</p>
      {lead && <div className="row"><Link className="btn big" href={open ? `/basvuru/${lead.slug}` : `/etkinlik/${lead.slug}`}>{open ? "Kampa başvur" : lead.name}</Link>{open && <strong>Son gün {fmtDateTime(lead.applyClosesAt)}</strong>}</div>}
    </div></div></section>

    {lead && brief && <section className="band night"><div className="wrap">
      <div className="bandhead"><h2 className="display"><Link href={`/etkinlik/${lead.slug}`}>{lead.name}</Link></h2><p>Programcı ve tasarımcılar aynı masada. {brief.quotaProgrammer + brief.quotaDesigner} kişilik kontenjanın {brief.quotaProgrammer} kişisi programcı, {brief.quotaDesigner} kişisi tasarımcı.</p></div>
      <ol className="trail">{steps(lead).map(([date, title, text]) => <li key={title}><span className="tentmark" aria-hidden /><strong className="display">{date}</strong><span className="strong">{title}</span><span>{text}</span></li>)}</ol></div></section>}

    {brief && brief.trainings.length > 0 && <section className="band"><div className="wrap lessons">
      <div className="stack"><h2 className="display">Kampta ne öğreneceksin</h2><p>Daha önce oyun yapmış olman gerekmiyor.</p></div>
      <ul>{brief.trainings.map((x) => <li key={x.id}><h3>{x.title}</h3><span className="hours">{fmtHours(x.minutes)}</span><p className="soft">{x.description}</p></li>)}</ul></div></section>}

    {games.length > 0 && <section className="band peach"><div className="wrap">
      <div className="bandhead"><h2 className="display">Önceki kamplardan çıkan oyunlar</h2><Link href="/oyunlar" className="strong">Bütün oyunlar</Link></div>
      <ul className="games four">{games.map((g) => <li key={g.id}><Link className="gamecard" href={`/etkinlik/${g.event}/oyun/${g.slug}`}><span className="art">{g.cover ? <img src={`/api/files/${g.cover}`} alt="" loading="lazy" /> : <Sprite sprite={makeSprite(g.id, [g.accent, g.thread], g.ground)} />}</span><span className="strong">{g.title}</span><span className="small">{[g.genre, g.eventName].filter(Boolean).join(", ")}</span></Link></li>)}</ul></div></section>}

    <section className="band"><div className="wrap">
      <div className="bandhead"><h2 className="display">Etkinlikler</h2><Link href="/arsiv" className="strong">Tüm arşiv</Link></div>
      {live.length + archive.length ? <div className="grid" style={{ "--min": "26rem" } as React.CSSProperties}>{[...live, ...archive.slice(0, 4)].map((e) => <EventCard key={e.id} event={e} />)}</div> : <Empty>Şu an yayında etkinlik yok. Yeni tarihler burada duyurulur.</Empty>}</div></section>

    {brief && brief.faqs.length > 0 && <section className="band sand"><div className="wrap">
      <div className="bandhead"><h2 className="display">Sık sorulanlar</h2></div>
      <div className="faq">{brief.faqs.map((f) => <div key={f.id}><h3>{f.question}</h3><p className="soft pre">{f.answer}</p></div>)}</div></div></section>}

    {open && <section className="band closing"><div className="wrap"><h2 className="display">Takımında bir yer boş.</h2><Link className="btn big" href={`/basvuru/${lead.slug}`}>Kampa başvur</Link></div></section>}
  </main>;
}
