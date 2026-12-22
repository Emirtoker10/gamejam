import Link from "next/link";
import { Empty, one, PageHead, pageNo, Table, type Search } from "@/components/ui";
import { db } from "@/db/client";
import { fmtShort } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { commands } from "@/modules/registry";
import { auditTrail } from "@/modules/reports/queries";
export const metadata = { title: "İşlem kayıtları" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) {
  const { event: e } = await eventPage((await params).slug, "event.manage"), page = pageNo((await searchParams).sayfa), all = await auditTrail(db, e.id, page), rows = all.slice(0, 40);
  return <><PageHead title="İşlem kayıtları">Kim, ne zaman, ne yaptı. Kayıtlar değiştirilemez.</PageHead>{rows.length ? <Table caption="İşlem kayıtları" head={["Tarih", "Kişi", "İşlem", "Ayrıntı"]}>{rows.map((r) => <tr key={r.id}><td className="nowrap num">{fmtShort(r.at)}</td><td>{r.actor ?? "Sistem"}</td><td>{commands.get(r.action)?.summary ?? r.action}</td><td className="small break">{Object.entries(r.data).filter(([, v]) => v !== null && v !== "").map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(", ")}</td></tr>)}</Table> : <Empty>Kayıt yok.</Empty>}<nav className="pager" aria-label="Sayfalar">{page > 1 && <Link className="btn ghost sm" href={`?sayfa=${page - 1}`}>Yeniler</Link>}{all.length > 40 && <Link className="btn ghost sm" href={`?sayfa=${page + 1}`}>Eskiler</Link>}</nav></>;
}
