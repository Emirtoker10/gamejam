import Link from "next/link";
import { Area, CommandForm, Field, Select } from "@/components/client/form";
import { SupportList } from "@/components/panel/Support";
import { Action, Badge, Empty, PageHead, Table } from "@/components/ui";
import { db } from "@/db/client";
import { fmtDateTime, fmtShort, toLocalInput } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { readJamTheme } from "@/modules/jam/commands";
import { deadlineHistory, manageTeams, supportQueue } from "@/modules/teams/queries";

export const metadata = { title: "Tema, süre, teslim" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, locked } = await eventPage(slug, "jam.manage"), [theme, d, support, history] = await Promise.all([readJamTheme(db, e.id, { manager: true }), manageTeams(e.id), supportQueue(e.id), deadlineHistory(e.id)]);
  const secret = "theme" in theme ? theme : null;
  return <div className="stack loose"><PageHead title="Tema, süre, teslim">{e.jamStartsAt && `${fmtDateTime(e.jamStartsAt)} – ${fmtDateTime(e.jamEndsAt)}`}</PageHead>
    <section className="card stack"><h2>Yarışma teması</h2>{theme.state === "revealed" ? <p><span className="strong">{secret!.theme}</span>, {fmtDateTime(theme.revealAt)} tarihinde açıklandı.</p> : <>{secret && <p className="note">Şu an yalnızca siz görüyorsunuz. {fmtDateTime(secret.revealAt)} tarihinde herkese açılacak.</p>}{!locked && <CommandForm command="jam.setTheme" values={{ eventId: e.id }} submit="Temayı kaydet"><div className="cols"><Field name="jamTheme" label="Tema" defaultValue={secret?.theme} autoComplete="off" required /><Field name="revealAt" label="Açıklanma zamanı" type="datetime-local" defaultValue={toLocalInput(secret?.revealAt ?? e.jamStartsAt)} required /></div><Area name="jamThemeNote" label="Açıklama" defaultValue={secret?.note} /></CommandForm>}</>}</section>
    <section className="stack"><h2>Takımların durumu</h2>{d.teams.length ? <Table caption="Takım izleme" head={["Takım", "Oyun", "Sürüm", "Günlük", "Görev", "Destek", "Yayın"]}>{d.teams.map((x) => <tr key={x.team.id}><td><span className="strong">{x.team.name}</span>{x.team.extendedUntil && <p className="soft small">Ek süre: {fmtShort(x.team.extendedUntil)}</p>}</td><td>{x.game ?? <span className="soft">Künye yok</span>}{x.gameStatus && <p><Badge value={x.gameStatus} text={{ draft: "Teslim yok", submitted: "Teslim edildi", published: "Yayında" }[x.gameStatus]} /></p>}</td><td className="num">{x.versions || "—"}{x.lastVersionAt && <p className="soft small nowrap">{fmtShort(x.lastVersionAt)}</p>}</td><td className="num">{x.devlogs}</td><td className="num">{x.tasksDone}/{x.tasks}</td><td className="num">{x.openSupport || "—"}</td><td>{x.gameId && x.versions > 0 && !locked && <Action command="games.publish" values={{ gameId: x.gameId, publish: x.gameStatus === "published" ? "" : "1" }}>{x.gameStatus === "published" ? "Yayından kaldır" : "Yayınla"}</Action>}</td></tr>)}</Table> : <Empty action={<Link className="btn ghost sm" href={`/yonetim/${slug}/takimlar`}>Takımları kur</Link>}>Takım yok.</Empty>}</section>
    {!locked && e.jamEndsAt && <section className="card"><h2>Süre uzat</h2><CommandForm command="jam.extend" values={{ eventId: e.id }} submit="Süreyi uzat" confirm="Yeni son tarih ilgili takımlara bildirilecek."><div className="cols"><Select name="teamId" label="Kimin için?" empty="Tüm takımlar" options={d.teams.map((x): [string, string] => [x.team.id, x.team.name])} /><Field name="newEnd" label="Yeni son tarih" type="datetime-local" defaultValue={toLocalInput(e.jamEndsAt)} required /></div><Field name="reason" label="Gerekçe" required /></CommandForm></section>}
    {history.length > 0 && <section className="stack"><h2>Süre değişiklikleri</h2><ul className="list card">{history.map(({ d: h, team, by }) => <li key={h.id}>{fmtShort(h.at)}, {team ?? "Tüm takımlar"}: {fmtShort(h.oldEnd)} yerine {fmtShort(h.newEnd)}. {h.reason} <span className="soft">({by})</span></li>)}</ul></section>}
    <section className="stack"><h2>Destek talepleri</h2><SupportList rows={support} locked={locked} /></section></div>;
}
