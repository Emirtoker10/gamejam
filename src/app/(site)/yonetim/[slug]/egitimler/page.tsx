import Link from "next/link";
import { Area, Checks, CommandForm, Field } from "@/components/client/form";
import { Action, Empty, Exports, PageHead } from "@/components/ui";
import { fmtDateTime, fmtHours, toLocalInput } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { manageData } from "@/modules/events/queries";
import { listTrainings, type TrainingRow } from "@/modules/trainings/queries";

export const metadata = { title: "Eğitimler" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, locked } = await eventPage(slug, "trainings.manage"), [rows, { members }] = await Promise.all([listTrainings(e.id), manageData(e.id)]);
  const staff = (role: string) => members.filter((m) => m.role === role && m.isActive).map((m): [string, string] => [m.userId, m.name]);
  const form = (x?: TrainingRow) => <CommandForm command="trainings.save" values={{ eventId: e.id, trainingId: x?.id }} submit={x ? "Kaydet" : "Eğitim ekle"} reset={!x}><Field name="title" label="Başlık" defaultValue={x?.title} required /><Area name="description" label="İçerik" defaultValue={x?.description} /><div className="cols"><Field name="startsAt" label="Başlangıç" type="datetime-local" defaultValue={toLocalInput(x?.startsAt ?? e.campStartsAt)} required /><Field name="plannedMinutes" label="Süre (dakika)" type="number" min={15} defaultValue={x?.plannedMinutes ?? 120} required /><Field name="location" label="Yer" defaultValue={x?.location} /></div><Checks name="instructors" legend="Eğitmenler" options={staff("instructor")} selected={x?.staff.filter((s) => s.role === "instructor").map((s) => s.userId)} /><Checks name="assistants" legend="Yardımcı eğitmenler" options={staff("assistant")} selected={x?.staff.filter((s) => s.role === "assistant").map((s) => s.userId)} /></CommandForm>;
  return <div className="stack loose"><PageHead title="Eğitimler" action={<Exports eventId={e.id} report="egitimler" />}>Tarih ya da yer değişince katılımcılara ve eğitmenlere bildirim gider.</PageHead>
    {!locked && <details className="card" open={!rows.length}><summary>Yeni eğitim</summary>{form()}</details>}
    {rows.length ? rows.map((x) => <details key={x.id} className="card"><summary>{x.title} <span className="soft small">{fmtDateTime(x.startsAt)}, {fmtHours(x.plannedMinutes)}. {x.staff.map((s) => s.name).join(", ") || "Eğitmen atanmadı"}</span></summary><div className="stack"><p><Link href={`/panel/${slug}/egitimler/${x.id}`}>Eğitim sayfası, materyaller ve yoklama</Link></p>{!locked && <>{form(x)}<Action command="trainings.delete" values={{ trainingId: x.id }} variant="danger" confirm={`${x.title} ve yoklama kayıtları silinecek.`}>Eğitimi sil</Action></>}</div></details>) : <Empty>Henüz eğitim yok.</Empty>}</div>;
}
