import type { Metadata } from "next";
import Link from "next/link";
import { Empty, one, PageHead, pageNo, Pager, type Search } from "@/components/ui";
import { Sprite } from "@/components/event/Sprite";
import { publishedGames } from "@/modules/jam/queries";
import { makeSprite } from "@/modules/teams/sprite";

export const metadata: Metadata = { title: "Oyunlar" };
export default async function Games({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams, q = one(sp.q).slice(0, 80), page = pageNo(sp.sayfa), { rows, count, size } = await publishedGames(q, page);
  return <main id="icerik"><div className="wrap"><PageHead title="Oyunlar">Kamplarda ve jamlerde üretilen, yayınlanmış oyunlar.</PageHead>
    <form className="form inline" style={{ marginBottom: "1.5rem" }} role="search"><div className="field"><label htmlFor="q">Oyun ya da tür</label><input id="q" name="q" type="search" defaultValue={q} /></div><button className="btn">Ara</button></form>
    {rows.length ? <ul className="games">{rows.map((g) => <li key={g.id}><Link className="gamecard" href={`/etkinlik/${g.event}/oyun/${g.slug}`}><span className="art">{g.cover ? <img src={`/api/files/${g.cover}`} alt="" loading="lazy" /> : <Sprite sprite={makeSprite(g.id, [g.accent, g.thread], g.ground)} />}</span><span className="strong">{g.title}</span><span className="soft small">{[g.genre, g.eventName].filter(Boolean).join(", ")}</span></Link></li>)}</ul> : <Empty>{q ? "Aramanızla eşleşen oyun yok." : "Henüz yayınlanmış oyun yok."}</Empty>}
    <Pager page={page} count={count} size={size} params={{ q }} /></div></main>;
}
