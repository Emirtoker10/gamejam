import { Badge, Empty, PageHead, Table } from "@/components/ui";
import { db } from "@/db/client";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { attendanceReport } from "@/modules/attendance/queries";

export const metadata = { title: "Devam durumum" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event, user } = await eventPage((await params).slug, "participate"), r = await attendanceReport(db, event.id, user.id), me = r.rows[0];
  if (!me || !r.sessions.length) return <><PageHead title="Devam durumum" /><Empty>Henüz yoklama alınan eğitim yok.</Empty></>;
  return <div className="stack loose"><PageHead title="Devam durumum" />
    <section className="card stack"><p><span className="display num" style={{ fontSize: "3.4rem" }}>%{fmtNumber(me.rate ?? 0)}</span></p><div className="meter" role="img" aria-label={`Devam %${fmtNumber(me.rate ?? 0)}, alt sınır %${r.config.minRate}`}><i style={{ width: `${me.rate ?? 0}%` }} /><b style={{ left: `${r.config.minRate}%` }} /></div><p className="soft">Çizgi, belge için gereken en düşük orandır: %{r.config.minRate}. Geç katılım %{r.config.lateCredit} sayılır{r.config.excused === "exclude" ? "; mazeretli dersler hesaba katılmaz" : ""}.</p></section>
    <Table caption="Oturumlar" head={["Eğitim", "Oturum", "Tarih", "Durum"]}>{r.sessions.map((s, i) => <tr key={s.id}><td className="strong">{s.training}</td><td>{s.label}</td><td className="nowrap">{fmtDateTime(s.startsAt)}</td><td><Badge value={me.statuses[i] ?? "absent"} text={me.statuses[i] ? undefined : "Kayıt yok"} /></td></tr>)}</Table></div>;
}
