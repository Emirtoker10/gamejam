import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Countdown } from "@/components/client/widgets";
import { progressOf } from "@/components/event/EventCard";
import { Motif, Rug } from "@/components/event/Motif";
import { themeVars } from "@/components/event/theme";
import { Table } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtDay, fmtHours, fmtNumber, fmtTime } from "@/lib/format";
import { publicPage } from "@/lib/guard";
import { ROLE_LABELS } from "@/lib/permissions";
import type { SectionKey } from "@/modules/events/config";
import { publicEventData } from "@/modules/events/queries";
import { nextMilestone, PHASES, phaseOf } from "@/modules/events/rules";
import { makeMotif } from "@/modules/teams/motif";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { event } = await publicPage((await params).slug); return { title: event.name, description: event.tagline || undefined }; }

export default async function EventPage({ params }: P) {
  const { event: e, theme, preview, roles } = await publicPage((await params).slug);
  const d = await publicEventData(e, theme), now = new Date(), phase = phaseOf(e, now), next = nextMilestone(e, now);
  const motifs = d.motifs.length ? d.motifs.map((m) => m.motif) : [1, 2, 3].map((n) => makeMotif(`${e.slug}-${n}`, [theme.accent, theme.thread], theme.ground));
  const stages: [string, Date | null, Date | null][] = [["Başvuru", e.applyOpensAt, e.applyClosesAt], ["Eğitim kampı", e.campStartsAt, e.campEndsAt], ["Game Jam", e.jamStartsAt, e.jamEndsAt], ["Halk oylaması", e.votingOpensAt, e.votingClosesAt], ["Sonuçlar", e.resultsAt, null]];
  const gameById = new Map(d.games.map((g) => [g.id, g])), days = [...new Set(d.trainings.map((x) => fmtDay(x.startsAt)))];

  const sections: Partial<Record<SectionKey, ReactNode>> = {
    countdown: next && <Section title={next.label}><Countdown to={next.at.toISOString()} serverNow={+now} /><p className="soft" style={{ marginTop: "1rem" }}>{fmtDateTime(next.at)}</p></Section>,
    about: (e.description || d.jamTheme || d.announcements.length > 0) && <Section title="Hakkında"><div className="split"><div className="stack">{e.description && <p className="prose pre">{e.description}</p>}{d.jamTheme && <div className="card"><p className="soft">Yarışma teması</p><p className="display" style={{ fontSize: "2.6rem" }}>{d.jamTheme.theme}</p>{d.jamTheme.note && <p>{d.jamTheme.note}</p>}</div>}</div>
      <div className="stack">{d.announcements.map((a) => <article key={a.id} className="stack tight"><h3>{a.title}</h3><p className="pre">{a.body}</p><p className="soft small">{fmtDate(a.publishedAt)}</p></article>)}
        {d.stats && <dl className="facts">{([["Başvuru", d.stats.applications], ["Katılımcı", d.stats.participants], ["Takım", d.stats.teams], ["Oyun", d.stats.games], ["Eğitim", fmtHours(d.stats.trainingMinutes)], ["Halk oyu", d.stats.votes]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>}</div></div></Section>,
    timeline: <Section title="Aşamalar"><ol className="stages">{stages.filter((s) => s[1]).map(([name, from, to]) => { const state = to ? (to < now ? "done" : from! <= now ? "now" : "") : from! <= now ? "done" : ""; return <li key={name} className={state} aria-current={state === "now" ? "step" : undefined}><span className="knot" aria-hidden /><span>{name}</span><span className="num soft">{to ? `${fmtDate(from)} – ${fmtDate(to)}` : fmtDateTime(from)}</span></li>; })}</ol></Section>,
    schedule: d.trainings.length > 0 && <Section title="Eğitim programı"><div className="schedule">{days.map((day) => <article key={day}><h3>{day}</h3><ul className="list">{d.trainings.filter((x) => fmtDay(x.startsAt) === day).map((x) => <li key={x.id}><p className="strong">{x.title}</p><p className="soft small">{fmtTime(x.startsAt)}, {fmtHours(x.minutes)}{x.location && `, ${x.location}`}{x.staff.length > 0 && `. ${x.staff.join(", ")}`}</p></li>)}</ul></article>)}</div></Section>,
    people: d.people.length > 0 && e.config.visibility.people && <Section title="Ekip"><div className="stack loose">{(["organizer", "instructor", "assistant", "jury"] as const).map((role) => { const list = d.people.filter((p) => p.role === role); return list.length > 0 && <div key={role} className="stack"><h3>{ROLE_LABELS[role]}</h3><ul className="people">{list.map((p) => <li key={p.id} className="person">{p.avatar ? <img className="avatar" src={`/api/files/${p.avatar}`} alt="" loading="lazy" /> : <Motif className="avatar" motif={makeMotif(p.id, [theme.accent, theme.thread], theme.ground, 9)} />}<span><span className="strong">{p.name}</span>{p.title && <span className="soft small" style={{ display: "block" }}>{p.title}</span>}</span></li>)}</ul></div>; })}</div></Section>,
    games: (d.games.length > 0 || d.teams.length > 0) && <Section title={d.games.length ? "Oyunlar" : "Takımlar"} id="sonuclar"><div className="stack loose">
      {d.ranking && <div className="stack"><Table caption="Sonuç sıralaması" head={["Sıra", "Oyun", "Takım", "Puan"]}>{d.ranking.map((r) => <tr key={r.gameId} className="ranking"><td className="display num" style={{ fontSize: "1.8rem" }}>{r.rank}</td><td>{gameById.has(r.gameId) ? <Link href={`/etkinlik/${e.slug}/oyun/${gameById.get(r.gameId)!.slug}`}>{r.title}</Link> : r.title}</td><td>{r.teamName}</td><td className="num">{fmtNumber(r.score, 2)}</td></tr>)}</Table>
        <ul className="people">{d.awards.filter((a) => a.gameId).map((a) => <li key={a.id}><p className="soft small">{a.name}</p><p className="strong">{d.ranking!.find((r) => r.gameId === a.gameId)?.title}</p>{a.prize && <p className="small">{a.prize}</p>}</li>)}</ul></div>}
      {d.games.length > 0 ? <ul className="games">{d.games.map((g) => <li key={g.id}><Link href={`/etkinlik/${e.slug}/oyun/${g.slug}`} className="gamecard"><span className="art">{g.cover ? <img src={`/api/files/${g.cover}`} alt="" loading="lazy" /> : <Motif motif={d.motifs.find((m) => m.teamId === g.teamId)?.motif ?? motifs[0]!} />}</span><span className="strong">{g.title}</span><span className="soft small">{g.team}{g.genre && `, ${g.genre}`}</span></Link></li>)}</ul>
        : <ul className="games">{d.teams.map((tm) => <li key={tm.id} className="gamecard"><span className="art">{tm.logo ? <img src={`/api/files/${tm.logo}`} alt="" /> : <Motif motif={d.motifs.find((m) => m.teamId === tm.id)!.motif} title={`${tm.name} takımının motifi`} />}</span><span className="strong">{tm.name}</span><span className="soft small">{tm.members.join(", ")}</span></li>)}</ul>}</div></Section>,
    rules: e.rules && <Section title="Kurallar"><p className="prose pre">{e.rules}</p></Section>,
    sponsors: d.sponsors.length > 0 && <Section title="Sponsorlar"><ul className="people">{d.sponsors.map((s) => <li key={s.id} className="person">{s.logo && <img className="avatar" style={{ objectFit: "contain", background: "#fff", padding: 3 }} src={`/api/files/${s.logo}`} alt="" />}<span>{s.url ? <a href={s.url} rel="noopener nofollow" target="_blank" className="strong">{s.name}</a> : <span className="strong">{s.name}</span>}<span className="soft small" style={{ display: "block" }}>{s.tier}</span></span></li>)}</ul></Section>,
    faq: d.faqs.length > 0 && <Section title="Sık sorulanlar"><div className="prose">{d.faqs.map((f) => <details key={f.id}><summary>{f.question}</summary><p className="pre">{f.answer}</p></details>)}</div></Section>,
    media: d.posts.length > 0 && <Section title="Kareler"><ul className="shots">{d.posts.map((p) => <li key={p.id}>{p.kind === "video" ? <video src={`/api/files/${p.fileId}`} controls preload="metadata" /> : <img src={`/api/files/${p.thumb ?? p.fileId}`} alt={p.caption || "Etkinlikten bir kare"} loading="lazy" />}</li>)}</ul></Section>,
  };
  const bg = theme.layout.hero === "cover" && theme.coverFileId ? theme.coverFileId : theme.backgroundFileId;
  return <main id="icerik" className="flush themed" style={themeVars(theme)} data-font={theme.font}>
    {preview && <p className="note warn" style={{ borderRadius: 0, textAlign: "center" }}>Yayın ön izlemesi. Bu sayfayı yalnızca etkinliği yönetenler görür.</p>}
    <header className={`hero ${theme.layout.hero}`} data-font={theme.font} style={bg ? { backgroundImage: `url(/api/files/${bg})` } : undefined}><div className="wrap"><div className="copy stack loose">
      {theme.logoFileId && <img src={`/api/files/${theme.logoFileId}`} alt={`${e.name} logosu`} style={{ maxHeight: "5rem", width: "auto", justifySelf: "start" }} />}
      <h1 className="display">{e.name}</h1>{e.tagline && <p className="lead">{e.tagline}</p>}
      <dl className="facts"><div><dt>Durum</dt><dd>{PHASES[phase]}</dd></div>{e.location && <div><dt>Yer</dt><dd>{e.location}</dd></div>}<div><dt>Kontenjan</dt><dd>{e.quotaProgrammer} programcı, {e.quotaDesigner} tasarımcı</dd></div></dl>
      <div className="row">{phase === "apply" && <Link className="btn primary" href={`/basvuru/${e.slug}`}>Başvur</Link>}{roles.length > 0 && <Link className="btn ghost" href={`/panel/${e.slug}`}>Etkinlik alanım</Link>}{phase !== "apply" && phase !== "archived" && !roles.length && <Link className="btn ghost" href={`/basvuru/${e.slug}`}>Başvuru durumum</Link>}</div></div>
      {theme.layout.hero === "weave" && <div className="loom"><Rug motifs={motifs} cols={4} rows={5} progress={progressOf(e)} ground={theme.ground} thread={theme.thread} label={d.motifs.length ? "Takım motiflerinden dokunan etkinlik halısı" : "Etkinlik halısı"} /></div>}</div></header>
    {theme.layout.sections.filter((s) => s.on).map((s) => sections[s.key] && <div key={s.key}>{sections[s.key]}</div>)}
    {(e.contactEmail || e.contactPhone) && <Section title="İletişim"><p>{e.contactEmail && <a href={`mailto:${e.contactEmail}`}>{e.contactEmail}</a>} {e.contactPhone}</p></Section>}
  </main>;
}
const Section = ({ title, children, id }: { title: string; children: ReactNode; id?: string }) => <section className="section" id={id}><div className="wrap"><h2 className="display">{title}</h2>{children}</div></section>;
