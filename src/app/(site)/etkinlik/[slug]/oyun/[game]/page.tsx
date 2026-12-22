import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommandForm } from "@/components/client/form";
import { GameFrame } from "@/components/client/widgets";
import { themeVars } from "@/components/event/theme";
import { embedUrl } from "@/components/event/video";
import { db } from "@/db/client";
import { fmtDateTime } from "@/lib/format";
import { publicPage } from "@/lib/guard";
import { publicGame } from "@/modules/events/queries";
import { juryVersions } from "@/modules/jam/commands";
import { playUrl } from "@/modules/jam/play";
import { myVote } from "@/modules/jury/queries";
import { label } from "@/modules/reports/labels";

type P = { params: Promise<{ slug: string; game: string }> };
const load = async (params: P["params"]) => { const { slug, game } = await params; const page = await publicPage(slug); const data = await publicGame(page.event.id, game); if (!data) notFound(); return { ...page, ...data }; };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { game } = await load(params); return { title: game.title, description: game.description.slice(0, 150) }; }

export default async function GamePage({ params }: P) {
  const { event: e, theme, game: g, team, members, shots, user } = await load(params);
  const version = (await juryVersions(db, [g.id])).get(g.id), now = new Date(), video = embedUrl(g.videoUrl);
  const voting = e.status === "published" && e.config.voting.enabled && e.votingOpensAt && e.votingClosesAt && e.votingOpensAt <= now && e.votingClosesAt > now;
  const vote = voting && user ? await myVote(e.id, user.id) : null;
  return <main id="icerik" className="themed" style={themeVars(theme)} data-font={theme.font}><div className="wrap stack loose">
    <header className="stack tight"><p><Link href={`/etkinlik/${e.slug}`}>{e.name}</Link></p><h1 className="display" style={{ fontSize: "clamp(2.8rem, 8vw, 5rem)" }}>{g.title}</h1><p className="soft">{[team.name, g.genre, g.engine].filter(Boolean).join(", ")}</p></header>
    <div className="split"><div className="stack loose">
      {version?.playKey ? <GameFrame src={playUrl(version.id)} title={g.title} /> : g.coverFileId && <img src={`/api/files/${g.coverFileId}`} alt={`${g.title} kapak görseli`} style={{ borderRadius: 8 }} />}
      {g.description && <p className="prose pre">{g.description}</p>}
      {video && <iframe className="player" src={video} title={`${g.title} tanıtım videosu`} allow="fullscreen; encrypted-media" loading="lazy" />}
      {shots.length > 0 && <ul className="shots">{shots.map((s, i) => <li key={s}><a href={`/api/files/${s}`}><img src={`/api/files/${s}`} alt={`${g.title} ekran görüntüsü ${i + 1}`} loading="lazy" /></a></li>)}</ul>}</div>
      <aside className="stack loose">
        {voting && <section className="card stack"><h2>Halkın favorisi</h2>{vote ? <p>{vote === g.id ? "Oyunuzu bu oyuna verdiniz." : "Oyunuzu başka bir oyuna verdiniz."}</p> : user ? <CommandForm command="votes.cast" values={{ gameId: g.id }} submit="Bu oyuna oy ver" confirm={`Oyunuzu ${g.title} için kullanacaksınız. Bu etkinlikte bir oy hakkınız var ve sonradan değiştirilemez.`} /> : <p><Link className="btn" href={`/giris?devam=/etkinlik/${e.slug}/oyun/${g.slug}`}>Oy vermek için giriş yap</Link></p>}<p className="soft small">Oylama {fmtDateTime(e.votingClosesAt)} tarihinde kapanır.</p></section>}
        {g.instructions && <section className="stack tight"><h2>Nasıl oynanır</h2><p className="pre">{g.instructions}</p></section>}
        <section className="stack tight"><h2>Takım</h2><ul className="stack tight">{members.map((m) => <li key={m.name}><span className="strong">{m.name}</span> <span className="soft">{m.duty || label(m.category)}</span></li>)}</ul></section>
        {g.technologies && <section className="stack tight"><h2>Teknolojiler</h2><p>{g.technologies}</p></section>}
        <div className="row">{version?.fileId && <a className="btn ghost" href={`/api/versions/${version.id}`} download>Dosyayı indir</a>}{(version?.downloadUrl ?? g.downloadUrl) && <a className="btn ghost" href={(version?.downloadUrl ?? g.downloadUrl)!} rel="noopener nofollow" target="_blank">İndirme sayfası</a>}{g.sourceUrl && <a className="btn ghost" href={g.sourceUrl} rel="noopener nofollow" target="_blank">Kaynak kodu</a>}</div>
      </aside></div></div></main>;
}
