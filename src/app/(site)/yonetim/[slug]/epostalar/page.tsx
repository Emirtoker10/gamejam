import Link from "next/link";
import { Action, Badge, Empty, one, PageHead, pageNo, Pager, Table, type Search } from "@/components/ui";
import { fmtShort } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { TEMPLATES, type TemplateKey } from "@/lib/mail";
import { emailLog } from "@/modules/comms/queries";
import { label } from "@/modules/reports/labels";
export const metadata = { title: "E-postalar" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) {
  const { slug } = await params, sp = await searchParams, { event: e } = await eventPage(slug, "event.manage"), status = one(sp.durum), page = pageNo(sp.sayfa), { rows, count, totals } = await emailLog(e.id, status, page);
  return <div className="stack"><PageHead title="E-postalar">Gönderilemeyen e-posta kendiliğinden beş kez denenir; başvuru ya da karar kaydı bundan etkilenmez.</PageHead><nav className="row" aria-label="Durum"><Link className={`btn sm ${status ? "ghost" : ""}`} href={`/yonetim/${slug}/epostalar`}>Tümü</Link>{totals.map((x) => <Link key={x.status} className={`btn sm ${status === x.status ? "" : "ghost"}`} href={`?durum=${x.status}`}>{label(x.status)} ({x.n})</Link>)}</nav>
    {rows.length ? <Table caption="E-postalar" head={["Alıcı", "Konu", "Durum", "Tarih", ""]}>{rows.map((m) => <tr key={m.id}><td className="break">{m.to}</td><td>{m.subject}<p className="soft small">{TEMPLATES[m.template as TemplateKey]?.label}</p></td><td><Badge value={m.status} />{m.lastError && m.status !== "sent" && <p className="soft small break">{m.lastError}</p>}<p className="soft small">{m.attempts} deneme</p></td><td className="nowrap">{fmtShort(m.sentAt ?? m.createdAt)}</td><td>{m.status === "failed" && <Action command="emails.retry" values={{ emailId: m.id }}>Yeniden dene</Action>}</td></tr>)}</Table> : <Empty>E-posta yok.</Empty>}<Pager page={page} count={count} size={30} params={{ durum: status }} /></div>;
}
