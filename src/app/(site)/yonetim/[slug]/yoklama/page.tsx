import Link from "next/link";
import { Badge, Empty, Exports, PageHead, Table } from "@/components/ui";
import { db } from "@/db/client";
import { fmtNumber, fmtShort } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { attendanceReport } from "@/modules/attendance/queries";

export const metadata = { title: "Yoklama" };
const SHORT = { present: "✓", late: "G", excused: "M", absent: "✕" } as const, NAME = { present: "Katıldı", late: "Geç", excused: "Mazeretli", absent: "Devamsız" } as const;
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e } = await eventPage(slug, "attendance.manage"), r = await attendanceReport(db, e.id);
  return <div className="stack loose"><PageHead title="Yoklama" action={<Exports eventId={e.id} report="yoklama" />}>En az %{r.config.minRate} devam gerekiyor. ✓ katıldı, G geç, M mazeretli, ✕ devamsız, – kayıt yok.</PageHead>
    {!r.sessions.length ? <Empty>Başlamış yoklama oturumu yok.</Empty> : <Table caption="Devam çizelgesi" head={["Katılımcı", "Devam", "Durum", ...r.sessions.map((s) => <Link key={s.id} href={`/panel/${slug}/yoklama/${s.id}`} title={`${s.training}, ${s.label}`}>{fmtShort(s.startsAt)}</Link>)]}>{r.rows.map((p) => <tr key={p.userId}><td className="strong nowrap">{p.name}</td><td className="num">{p.rate === null ? "—" : `%${fmtNumber(p.rate)}`}</td><td><Badge value={p.standing === "ok" ? "present" : p.standing} text={{ ok: "Yeterli", warning: "Sınırda", failing: "Yetersiz", unknown: "Veri yok" }[p.standing]} /></td>{p.statuses.map((s, i) => <td key={i} title={s ? NAME[s] : "Kayıt yok"}><span aria-hidden>{s ? SHORT[s] : "–"}</span><span className="sr">{s ? NAME[s] : "Kayıt yok"}</span></td>)}</tr>)}</Table>}</div>;
}
