import type { Metadata } from "next";
import { EventCard } from "@/components/event/EventCard";
import { Empty, one, PageHead, type Search } from "@/components/ui";
import { archiveYears, publicEvents } from "@/modules/events/queries";

export const metadata: Metadata = { title: "Arşiv" };
export default async function Archive({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams, q = one(sp.q).slice(0, 80), year = one(sp.yil);
  const [events, years] = await Promise.all([publicEvents({ archived: true, q, year }), archiveYears()]);
  return <main id="icerik"><div className="wrap"><PageHead title="Arşiv">Tamamlanan etkinlikler, o yılki tasarımlarıyla saklanır.</PageHead>
    <form className="form inline" style={{ marginBottom: "1.5rem" }} role="search"><div className="field"><label htmlFor="q">Etkinlik ya da oyun adı</label><input id="q" name="q" type="search" defaultValue={q} /></div>
      <div className="field"><label htmlFor="yil">Yıl</label><select id="yil" name="yil" defaultValue={year}><option value="">Tümü</option>{years.map((y) => <option key={y}>{y}</option>)}</select></div><button className="btn">Ara</button></form>
    {events.length ? <div className="grid" style={{ "--min": "26rem" } as React.CSSProperties}>{events.map((e) => <EventCard key={e.id} event={e} />)}</div> : <Empty>{q || year ? "Aramanızla eşleşen etkinlik yok." : "Henüz arşivlenmiş etkinlik yok."}</Empty>}</div></main>;
}
