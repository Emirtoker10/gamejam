import Link from "next/link";
import { Countdown } from "@/components/client/widgets";
import { Badge, Empty, PageHead } from "@/components/ui";
import { db } from "@/db/client";
import { fmtDateTime, fmtHours, fmtNumber, fmtShort } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { ROLE_LABELS } from "@/lib/permissions";
import { attendanceReport } from "@/modules/attendance/queries";
import { announcementsFor } from "@/modules/comms/queries";
import { nextMilestone, PHASES, phaseOf } from "@/modules/events/rules";
import { readJamTheme } from "@/modules/jam/commands";
import { inputsOf, myTeam, teamSpace } from "@/modules/teams/queries";
import { listTrainings } from "@/modules/trainings/queries";

export const metadata = { title: "Etkinlik alanı" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, user, roles, can, locked } = await eventPage(slug, "event.view"), b = `/panel/${slug}`, now = new Date(), next = nextMilestone(e, now), part = can("participate");
  const [news, trainings, jam, mine, inputs, teamId] = await Promise.all([announcementsFor(e.id, roles, false), listTrainings(e.id), readJamTheme(db, e.id), part ? attendanceReport(db, e.id, user.id) : null, part ? inputsOf(e.id, user.id) : null, part ? myTeam(e.id, user.id) : null]);
  const team = teamId ? await teamSpace(teamId) : null, own = part ? trainings : trainings.filter((x) => x.staff.some((s) => s.userId === user.id)), upcoming = (own.length ? own : trainings).filter((x) => x.startsAt > now).slice(0, 4), att = mine?.rows[0];
  const inputsOpen = part && !locked && !inputs && (!e.inputsDueAt || e.inputsDueAt > now);
  return <div className="stack loose"><PageHead title={PHASES[phaseOf(e)]}>{roles.map((r) => ROLE_LABELS[r]).join(", ")}</PageHead>
    {inputsOpen && <p className="note warn">Yaratıcı girdilerini henüz yazmadın{e.inputsDueAt && `; son tarih ${fmtDateTime(e.inputsDueAt)}`}. <Link href={`${b}/girdiler`}>Girdilerimi yaz</Link></p>}
    {att && (att.standing === "warning" || att.standing === "failing") && <p className={`note ${att.standing === "failing" ? "bad" : "warn"}`}>Devam oranın %{fmtNumber(att.rate ?? 0)}. Belge için en az %{mine!.config.minRate} gerekiyor.</p>}
    {next && <section className="card stack"><h2>{next.label}</h2><Countdown to={next.at.toISOString()} serverNow={+now} /><p className="soft">{fmtDateTime(next.at)}</p></section>}
    {jam.state === "revealed" && <section className="card"><p className="soft">Yarışma teması</p><p className="display" style={{ fontSize: "2.4rem" }}>{jam.theme}</p>{jam.note && <p>{jam.note}</p>}</section>}
    {jam.state === "hidden" && <p className="soft">Yarışma teması {fmtDateTime(jam.revealAt)} tarihinde herkese aynı anda açılacak.</p>}
    <div className="split"><section className="stack"><h2>Sıradaki eğitimler</h2>{upcoming.length ? <ul className="list card">{upcoming.map((x) => <li key={x.id}><Link className="strong" href={`${b}/egitimler/${x.id}`}>{x.title}</Link><p className="soft small">{fmtDateTime(x.startsAt)}, {fmtHours(x.plannedMinutes)}{x.location && `, ${x.location}`}</p></li>)}</ul> : <Empty>Yaklaşan eğitim yok.</Empty>}</section>
      <section className="stack"><h2>Duyurular</h2>{news.length ? <ul className="list card">{news.slice(0, 4).map((a) => <li key={a.id}><p className="strong">{a.title}</p><p className="small pre">{a.body.length > 160 ? `${a.body.slice(0, 160)}…` : a.body}</p><p className="soft small">{fmtShort(a.publishedAt)}</p></li>)}</ul> : <Empty>Duyuru yok.</Empty>}</section></div>
    {team && <section className="stack"><div className="row between"><h2>{team.team.name}</h2><Link href={`${b}/takim`}>Takım alanı</Link></div><ul className="people">{team.members.map((m) => <li key={m.userId}><p className="strong">{m.name}</p><p className="soft small">{m.duty || <Badge value={m.category} />}</p></li>)}</ul></section>}</div>;
}
