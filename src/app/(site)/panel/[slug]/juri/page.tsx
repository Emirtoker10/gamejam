import Link from "next/link";
import { Badge, Empty, PageHead, Table } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { juryQueue } from "@/modules/jury/queries";

export const metadata = { title: "Jüri" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, user } = await eventPage(slug, "jury.score"), rows = await juryQueue(e, user.id), done = rows.filter((r) => r.review?.status === "submitted").length;
  return <><PageHead title="Jüri değerlendirmesi">{e.juryDueAt && `Son tarih: ${fmtDateTime(e.juryDueAt)}. `}Diğer jüri üyelerinin puanlarını göremezsiniz.</PageHead>
    {rows.length ? <div className="stack"><p>{done} / {rows.length} oyun değerlendirildi</p><Table caption="Oyunlar" head={["Oyun", "Takım", "Durum", ""]}>{rows.map((r) => <tr key={r.game.id}><td className="strong">{r.game.title}</td><td>{r.team.name}</td><td><Badge value={r.review?.status === "submitted" ? "done" : r.review ? "doing" : "pending"} text={r.review?.status === "submitted" ? "Onaylandı" : r.review ? "Taslak" : "Başlanmadı"} /></td><td><Link className="btn ghost sm" href={`/panel/${slug}/juri/${r.game.id}`} aria-label={`${r.game.title} oyununu değerlendir`}>{r.review?.status === "submitted" ? "Görüntüle" : "Değerlendir"}</Link></td></tr>)}</Table></div> : <Empty>Oyunlar, teslim süresi dolunca burada açılır{e.jamEndsAt && ` (${fmtDateTime(e.jamEndsAt)})`}.</Empty>}</>;
}
