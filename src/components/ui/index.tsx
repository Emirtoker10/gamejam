import Link from "next/link";
import type { ReactNode } from "react";
import { CommandForm } from "@/components/client/form";
import { fmtNumber } from "@/lib/format";
import { label } from "@/modules/reports/labels";

const TONE: Record<string, string> = {
  accepted: "good", verified: "good", approved: "good", paid: "good", present: "good", published: "good", done: "good", resolved: "good", sent: "good", submitted: "info", reserve: "warn", late: "warn", excused: "warn", pending: "warn", doing: "warn", assigned: "warn", sending: "warn", queued: "info",
  rejected: "bad", absent: "bad", failed: "bad", expired: "bad", declined: "bad", failing: "bad", warning: "warn",
};
export const Badge = ({ value, text }: { value: string | null | undefined; text?: string }) => (value ? <span className={`badge ${TONE[value] ?? ""}`}>{text ?? label(value)}</span> : <span className="soft">—</span>);
export const PageHead = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <header className="pagehead"><div className="stack tight"><h1>{title}</h1>{children && <p className="soft">{children}</p>}</div>{action && <div className="row">{action}</div>}</header>;
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => <div className="empty"><p>{children}</p>{action}</div>;
export const Stats = ({ items }: { items: [string, ReactNode][] }) => <div className="stats">{items.map(([k, v]) => <dl className="stat" key={k}><dt>{k}</dt><dd className="display num">{v}</dd></dl>)}</div>;
export const Table = ({ head, children, caption }: { head: ReactNode[]; children: ReactNode; caption: string }) => <div className="tablewrap" tabIndex={0} role="region" aria-label={caption}><table><caption className="sr">{caption}</caption><thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
/** Tek serili yatay çubuk; değer her satırda yazılı olduğundan grafik aynı zamanda tablodur. */
export function Bars({ data, format = (n: number) => fmtNumber(n), two }: { data: { label: string; value: number }[]; format?: (n: number) => string; two?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="soft small">Henüz veri yok.</p>;
  return <ul className="bars">{data.map((d) => <li key={d.label} title={`${d.label}: ${format(d.value)}`}><span className="label">{d.label}</span><span className="track"><span className={`fill ${two ? "two" : ""}`} style={{ display: "block", width: `${(d.value / max) * 100}%` }} /></span><span className="num strong">{format(d.value)}</span></li>)}</ul>;
}
export const Action = ({ command, values, children, confirm, variant = "ghost" }: { command: string; values: Record<string, string | null>; children: string; confirm?: string; variant?: "ghost" | "danger" | "primary" }) => <CommandForm command={command} values={values} submit={children} confirm={confirm} variant={variant} small />;
export function Pager({ page, count, size, params }: { page: number; count: number; size: number; params: Record<string, string | undefined> }) {
  const last = Math.max(1, Math.ceil(count / size));
  if (last === 1) return null;
  const href = (p: number) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v) as [string, string][]), sayfa: String(p) })}`;
  return <nav className="pager" aria-label="Sayfalar">{page > 1 && <Link className="btn ghost sm" href={href(page - 1)}>Önceki</Link>}<span className="num">{page} / {last}</span>{page < last && <Link className="btn ghost sm" href={href(page + 1)}>Sonraki</Link>}</nav>;
}
export const Exports = ({ eventId, report }: { eventId: string; report: string }) => <div className="row" role="group" aria-label="Dışa aktar">{(["xlsx", "csv", "pdf"] as const).map((f) => <a key={f} className="btn ghost sm" href={`/api/export/${eventId}/${report}?format=${f}`} download>{f === "xlsx" ? "Excel" : f.toUpperCase()}</a>)}</div>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
export const pageNo = (v: string | string[] | undefined) => Math.min(10_000, Math.max(1, Math.floor(Number(one(v))) || 1));
export type Search = Promise<Record<string, string | string[] | undefined>>;
