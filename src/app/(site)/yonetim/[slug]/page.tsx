import Link from "next/link";
import { Field, CommandForm } from "@/components/client/form";
import { Action, Bars, PageHead, Stats } from "@/components/ui";
import { db } from "@/db/client";
import { cached } from "@/lib/cache";
import { fmtDateTime, fmtHours, fmtMoney, fmtNumber } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { emailLog } from "@/modules/comms/queries";
import { eventStats } from "@/modules/events/archive";
import { nextMilestone, PHASES, phaseOf } from "@/modules/events/rules";
import { budgetSummary, listEarnings } from "@/modules/finance/queries";
import { applicationCharts } from "@/modules/reports/queries";
import { supportQueue } from "@/modules/teams/queries";
import { listTrainings } from "@/modules/trainings/queries";

export const metadata = { title: "Özet" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, user, locked } = await eventPage(slug, "event.manage"), b = `/yonetim/${slug}`, now = new Date(), next = nextMilestone(e, now);
  const [stats, charts, budget, earnings, support, trainings, mail] = await cached(`event:${e.id}:ozet`, 10_000, () => Promise.all([eventStats(db, e.id), applicationCharts(db, e.id), budgetSummary(db, e.id), listEarnings(db, { eventId: e.id }), supportQueue(e.id), listTrainings(e.id), emailLog(e.id, "", 1, 1)]));
  const failed = mail.totals.find((x) => x.status === "failed")?.n ?? 0, waiting = charts.status.find((s) => s.label === "Bekliyor")?.value ?? 0, unreported = trainings.filter((x) => +x.startsAt + x.plannedMinutes * 60_000 < +now && !x.actualApprovedAt).length;
  const todo: [boolean, string, string][] = [[waiting > 0, `${waiting} başvuru karar bekliyor`, "/basvurular"], [unreported > 0, `${unreported} eğitimin gerçekleşen süresi onaylanmadı`, "/ucretler"], [earnings.some((x) => x.status === "pending"), `${earnings.filter((x) => x.status === "pending").length} hakediş onay bekliyor`, "/ucretler"], [support.some((s) => s.s.status !== "resolved"), `${support.filter((s) => s.s.status !== "resolved").length} destek talebi açık`, "/yarisma"], [failed > 0, `${failed} e-posta gönderilemedi`, "/epostalar"]];
  const open = todo.filter((x) => x[0] && !locked);
  return <div className="stack loose"><PageHead title={PHASES[phaseOf(e, now)]} action={<>{e.status === "draft" && <Action command="events.setStatus" values={{ eventId: e.id, status: "published" }} variant="primary" confirm="Etkinlik herkese açık olacak.">Yayınla</Action>}{e.status === "published" && <Action command="events.setStatus" values={{ eventId: e.id, status: "draft" }} confirm="Etkinlik sayfası ziyaretçilere kapanacak.">Taslağa al</Action>}<Link className="btn ghost sm" href={`/etkinlik/${slug}`}>{e.status === "draft" ? "Ön izle" : "Sayfayı aç"}</Link></>}>{next && `${next.label}: ${fmtDateTime(next.at)}`}</PageHead>
    {open.length > 0 && <section className="card"><h2>Bekleyen işler</h2><ul className="list">{open.map(([, text, href]) => <li key={text}><Link href={`${b}${href}`}>{text}</Link></li>)}</ul></section>}
    <Stats items={[["Başvuru", fmtNumber(stats.applications ?? 0)], ["Katılımcı", <>{stats.participants}<span className="soft">/{e.quotaProgrammer + e.quotaDesigner}</span></>], ["Takım", stats.teams], ["Yayında oyun", stats.games], ["Eğitim", fmtHours(stats.trainingMinutes ?? 0)], ["Katılım", stats.attendanceRate === null ? "—" : `%${fmtNumber(stats.attendanceRate)}`]]} />
    <div className="grid" style={{ "--min": "20rem" } as React.CSSProperties}><section className="card"><h2>Başvuru durumu</h2><Bars data={charts.status} /></section><section className="card"><h2>Sınıf dağılımı</h2><Bars data={charts.grade} /></section><section className="card"><h2>Bölümler</h2><Bars data={charts.department} /></section><section className="card"><h2>Kategori</h2><Bars data={charts.category} /></section></div>
    <section className="card"><h2>Bütçe</h2><div className="row between"><p>Gelir <span className="strong num">{fmtMoney(budget.income)}</span></p><p>Gider <span className="strong num">{fmtMoney(budget.expense)}</span></p><p>Fark <span className="strong num">{fmtMoney(budget.balance)}</span></p><Link href={`${b}/butce`}>Ayrıntı</Link></div></section>
    {!locked && e.status === "published" && <section className="card"><h2>Arşivle</h2><p className="prose" style={{ marginBottom: "1rem" }}>Arşivlenen etkinlik temasıyla saklanır ve tüm kayıtları salt okunur olur. Yalnızca sistem yöneticisi yeniden açabilir.</p><Action command="events.archive" values={{ eventId: e.id }} variant="danger" confirm={`${e.name} arşivlenecek ve düzenlemeye kapanacak.`}>Etkinliği arşivle</Action></section>}
    {locked && user.isAdmin && <section className="card"><h2>Arşivi yeniden aç</h2><CommandForm command="events.reopen" values={{ eventId: e.id }} submit="Yeniden aç" variant="danger" inline><Field name="reason" label="Gerekçe" required /></CommandForm></section>}</div>;
}
