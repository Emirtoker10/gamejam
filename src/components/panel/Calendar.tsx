import Link from "next/link";
import { dayKey, fmtTime } from "@/lib/format";

/** Ay görünümü (pazartesi başlar). Günler Türkiye saatine göre anahtarlanır. */
export function Calendar({ month, items, base }: { month: string; items: { id: string; title: string; startsAt: Date }[]; base: string }) {
  const [y, m] = month.split("-").map(Number) as [number, number], first = new Date(Date.UTC(y, m - 1, 1)), lead = (first.getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shift = (d: number) => new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7), title = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  return <section className="stack"><div className="row between"><h2>{title}</h2><nav className="row" aria-label="Ay"><Link className="btn ghost sm" href={`?gorunum=takvim&ay=${shift(-1)}`}>Önceki ay</Link><Link className="btn ghost sm" href={`?gorunum=takvim&ay=${shift(1)}`}>Sonraki ay</Link></nav></div>
    <p className="soft small calnote">Takvim geniş ekranda görünür; telefonda liste görünümünü kullanın.</p>
    <div className="cal">{["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map((d) => <div key={d} className="h">{d}</div>)}
      {Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => { const date = new Date(Date.UTC(y, m - 1, i - lead + 1)), key = date.toISOString().slice(0, 10); return <div key={key} className={date.getUTCMonth() !== m - 1 ? "out" : ""}><span className="num">{date.getUTCDate()}</span>{items.filter((x) => dayKey(x.startsAt) === key).map((x) => <Link key={x.id} href={`${base}/${x.id}`}>{fmtTime(x.startsAt)} {x.title}</Link>)}</div>; })}</div></section>;
}
