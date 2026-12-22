import Link from "next/link";
import { Calendar } from "@/components/panel/Calendar";
import { Badge, Empty, one, PageHead, type Search } from "@/components/ui";
import { dayKey, fmtDay, fmtHours, fmtTime } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { listTrainings } from "@/modules/trainings/queries";

export const metadata = { title: "Eğitimler" };
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Search }) {
  const { slug } = await params, sp = await searchParams, { event, user, can } = await eventPage(slug, "event.view"), rows = await listTrainings(event.id), base = `/panel/${slug}/egitimler`;
  const onlyMine = one(sp.benim) === "1", list = onlyMine ? rows.filter((r) => r.staff.some((s) => s.userId === user.id)) : rows, cal = one(sp.gorunum) === "takvim";
  const near = list.find((x) => x.startsAt > new Date()) ?? list.at(-1), month = /^\d{4}-(0[1-9]|1[0-2])$/.test(one(sp.ay)) ? one(sp.ay) : dayKey(near?.startsAt ?? new Date()).slice(0, 7), days = [...new Set(list.map((x) => fmtDay(x.startsAt)))];
  return <><PageHead title="Eğitimler" action={<><Link className={`btn sm ${cal ? "ghost" : ""}`} href={base}>Liste</Link><Link className={`btn sm ${cal ? "" : "ghost"}`} href="?gorunum=takvim">Takvim</Link>{can("support.handle") && <Link className="btn ghost sm" href={onlyMine ? base : "?benim=1"}>{onlyMine ? "Tüm eğitimler" : "Yalnızca benimkiler"}</Link>}</>} />
    {!list.length ? <Empty>Eğitim programı henüz yayınlanmadı.</Empty> : cal ? <Calendar month={month} items={list} base={base} /> :
      <div className="stack loose">{days.map((d) => <section key={d} className="stack"><h2>{d}</h2><ul className="list card">{list.filter((x) => fmtDay(x.startsAt) === d).map((x) => <li key={x.id} className="row between top"><div><Link className="strong" href={`${base}/${x.id}`}>{x.title}</Link><p className="soft small">{x.staff.map((s) => s.name).join(", ") || "Eğitmen atanmadı"}{x.location && `. ${x.location}`}</p></div><span className="row"><span className="num">{fmtTime(x.startsAt)}, {fmtHours(x.plannedMinutes)}</span>{x.staff.some((s) => s.userId === user.id) && <Badge value="submitted" text="Sizin eğitiminiz" />}</span></li>)}</ul></section>)}</div>}</>;
}
