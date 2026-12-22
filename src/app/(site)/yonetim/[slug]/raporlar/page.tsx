import { Bars, Empty, Exports, one, PageHead, type Search } from "@/components/ui";
import Link from "next/link";
import { asc } from "drizzle-orm";
import { db, t } from "@/db/client";
import { fmtHours, fmtMoney, fmtNumber } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { attendanceReport } from "@/modules/attendance/queries";
import { listEarnings } from "@/modules/finance/queries";
import { applicationCharts, REPORTS } from "@/modules/reports/queries";
export const metadata = { title: "Raporlar" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) {
  const { event: e, can } = await eventPage((await params).slug, "reports.view"), sp = await searchParams, f = { category: one(sp.kategori), grade: one(sp.sinif), facultyId: one(sp.fakulte), status: one(sp.durum) };
  const [c, faculties, earnings, att] = await Promise.all([applicationCharts(db, e.id, f), db.select().from(t.faculties).orderBy(asc(t.faculties.name)), listEarnings(db, { eventId: e.id }), attendanceReport(db, e.id)]);
  const by = (pick: (r: (typeof earnings)[number]) => number) => Object.entries(earnings.reduce<Record<string, number>>((m, r) => ({ ...m, [r.name]: (m[r.name] ?? 0) + pick(r) }), {})).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const perSession = att.sessions.map((s, i) => { const x = att.rows.map((r) => r.statuses[i]).filter((v) => v && v !== "excused"); return { label: s.training, value: x.length ? (x.filter((v) => v !== "absent").length / x.length) * 100 : 0 }; });
  const box = (title: string, node: React.ReactNode) => <section className="card"><h2>{title}</h2>{node}</section>;
  const pick = (name: string, text: string, value: string, options: [string, string][]) => <div className="field"><label htmlFor={name}>{text}</label><select id={name} name={name} defaultValue={value}><option value="">Tümü</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
  const filtered = Object.values(f).some(Boolean);
  return <div className="stack loose"><PageHead title="Raporlar">Dosyalar indirildiği andaki veriden üretilir.</PageHead>
    <section className="card"><ul className="list">{Object.entries(REPORTS).filter(([, r]) => can(r.permission)).map(([key, r]) => <li key={key} className="row between"><span className="strong">{r.label}</span><Exports eventId={e.id} report={key} /></li>)}</ul></section>
    <section className="stack"><h2>Başvurular</h2><form className="form inline">{pick("kategori", "Kategori", f.category, [["programmer", "Programcı"], ["designer", "Tasarımcı"]])}{pick("sinif", "Sınıf", f.grade, [["0", "Hazırlık"], ...["1", "2", "3", "4", "5", "6"].map((g): [string, string] => [g, `${g}. sınıf`])])}{pick("fakulte", "Fakülte", f.facultyId, faculties.map((x): [string, string] => [x.id, x.name]))}{pick("durum", "Durum", f.status, [["submitted", "Değerlendirmede"], ["accepted", "Asil"], ["reserve", "Yedek"], ["rejected", "Ret"]])}<div className="row"><button className="btn">Süz</button>{filtered && <Link className="btn ghost" href={`/yonetim/${e.slug}/raporlar`}>Temizle</Link>}</div></form>
      {c.category.length ? <div className="grid" style={{ "--min": "21rem" } as React.CSSProperties}>{box("Duruma göre", <Bars data={c.status} />)}{box("Kategoriye göre", <Bars data={c.category} />)}{box("Fakülteye göre", <Bars data={c.faculty} />)}{box("Bölüme göre", <Bars data={c.department} />)}{box("Sınıfa göre", <Bars data={c.grade} />)}{box("Tekrar başvuru", <Bars data={c.returning} />)}</div> : <Empty>Bu süzgece uyan başvuru yok.</Empty>}</section>
    <section className="stack"><h2>Eğitimler</h2><div className="grid" style={{ "--min": "21rem" } as React.CSSProperties}>{box("Eğitime göre katılım", <Bars data={perSession} format={(n) => `%${fmtNumber(n, 0)}`} />)}{box("Eğitmene göre süre", <Bars data={by((r) => r.minutes)} format={fmtHours} />)}{can("finance.manage") && box("Eğitmene göre hakediş", <Bars data={by((r) => r.amount)} format={fmtMoney} />)}</div></section></div>;
}
