import { Bars, Exports, PageHead } from "@/components/ui";
import { db } from "@/db/client";
import { fmtHours, fmtMoney, fmtNumber } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { attendanceReport } from "@/modules/attendance/queries";
import { listEarnings } from "@/modules/finance/queries";
import { applicationCharts, REPORTS } from "@/modules/reports/queries";
export const metadata = { title: "Raporlar" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event: e, can } = await eventPage((await params).slug, "reports.view"), [c, earnings, att] = await Promise.all([applicationCharts(db, e.id), listEarnings(db, { eventId: e.id }), attendanceReport(db, e.id)]);
  const by = (pick: (r: (typeof earnings)[number]) => number) => Object.entries(earnings.reduce<Record<string, number>>((m, r) => ({ ...m, [r.name]: (m[r.name] ?? 0) + pick(r) }), {})).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const perSession = att.sessions.map((s, i) => { const x = att.rows.map((r) => r.statuses[i]).filter((v) => v && v !== "excused"); return { label: s.training, value: x.length ? (x.filter((v) => v !== "absent").length / x.length) * 100 : 0 }; });
  const box = (title: string, node: React.ReactNode) => <section className="card"><h2>{title}</h2>{node}</section>;
  return <div className="stack loose"><PageHead title="Raporlar">Dosyalar indirildiği andaki veriden üretilir.</PageHead>
    <section className="card"><ul className="list">{Object.entries(REPORTS).filter(([, r]) => can(r.permission)).map(([key, r]) => <li key={key} className="row between"><span className="strong">{r.label}</span><Exports eventId={e.id} report={key} /></li>)}</ul></section>
    <div className="grid" style={{ "--min": "21rem" } as React.CSSProperties}>{box("Fakülteye göre başvuru", <Bars data={c.faculty} />)}{box("Bölüme göre başvuru", <Bars data={c.department} />)}{box("Sınıfa göre başvuru", <Bars data={c.grade} />)}{box("Tekrar başvuru", <Bars data={c.returning} />)}{box("Eğitime göre katılım", <Bars data={perSession} format={(n) => `%${fmtNumber(n, 0)}`} />)}{box("Eğitmene göre süre", <Bars data={by((r) => r.minutes)} format={fmtHours} />)}{can("finance.manage") && box("Eğitmene göre hakediş", <Bars data={by((r) => r.amount)} format={fmtMoney} />)}</div></div>;
}
