import { Bars, PageHead, Table } from "@/components/ui";
import { db } from "@/db/client";
import { fmtHours, fmtMoney, fmtNumber } from "@/lib/format";
import { adminPage } from "@/lib/guard";
import { yearComparison } from "@/modules/reports/queries";

export const metadata = { title: "Yıl karşılaştırması" };
export default async function Page() {
  await adminPage(); const rows = await yearComparison(db), asc = [...rows].reverse();
  const chart = (title: string, pick: (r: (typeof rows)[number]) => number, format?: (n: number) => string) => <section key={title} className="card"><h2>{title}</h2><Bars data={asc.map((r) => ({ label: r.name, value: pick(r) }))} format={format} /></section>;
  return <div className="stack loose"><PageHead title="Yıl karşılaştırması" /><div className="grid" style={{ "--min": "22rem" } as React.CSSProperties}>{chart("Başvuru", (r) => r.stats.applications ?? 0)}{chart("Yayınlanan oyun", (r) => r.stats.games ?? 0)}{chart("Eğitim saati", (r) => r.stats.trainingMinutes ?? 0, fmtHours)}{chart("Gider", (r) => r.expense, fmtMoney)}</div>
    <Table caption="Etkinlik karşılaştırması" head={["Etkinlik", "Başvuru", "Tekrar başvuran", "Kabul", "Katılımcı", "Takım", "Oyun", "Devam", "Gelir", "Gider"]}>{rows.map((r) => <tr key={r.id}><td className="strong">{r.name}</td><td className="num">{r.stats.applications}</td><td className="num">{r.stats.returning}</td><td className="num">{r.stats.accepted}</td><td className="num">{r.stats.participants}</td><td className="num">{r.stats.teams}</td><td className="num">{r.stats.games}</td><td className="num">{r.stats.attendanceRate === null ? "—" : `%${fmtNumber(r.stats.attendanceRate)}`}</td><td className="num nowrap">{fmtMoney(r.income)}</td><td className="num nowrap">{fmtMoney(r.expense)}</td></tr>)}</Table></div>;
}
