import { notFound } from "next/navigation";
import { Area, Check, CommandForm, Scores } from "@/components/client/form";
import { GameFrame } from "@/components/client/widgets";
import { embedUrl } from "@/components/event/video";
import { PageHead } from "@/components/ui";
import { db } from "@/db/client";
import { eventPage } from "@/lib/guard";
import { playUrl } from "@/modules/jam/play";
import { juryCriteria } from "@/modules/jury/commands";
import { juryGame } from "@/modules/jury/queries";

export const metadata = { title: "Oyunu değerlendir" };
export default async function Page({ params }: { params: Promise<{ slug: string; gameId: string }> }) {
  const { slug, gameId } = await params, { event: e, user, locked } = await eventPage(slug, "jury.score"), d = /^[0-9a-f-]{36}$/.test(gameId) ? await juryGame(e, gameId, user.id) : null; if (!d) notFound();
  const criteria = await juryCriteria(db, e.id), done = d.review?.status === "submitted", closed = locked || Boolean(e.juryDueAt && e.juryDueAt < new Date()), video = embedUrl(d.game.videoUrl);
  return <><PageHead title={d.game.title}>{[d.team.name, d.game.genre, d.game.engine].filter(Boolean).join(", ")}</PageHead><div className="split"><div className="stack loose">
    {d.version.playKey && <GameFrame src={playUrl(d.version.id)} title={d.game.title} />}<div className="row">{d.version.fileId && <a className="btn ghost sm" href={`/api/versions/${d.version.id}`} download>Paketi indir</a>}{d.version.downloadUrl && <a className="btn ghost sm" href={d.version.downloadUrl} rel="noopener nofollow" target="_blank">İndirme bağlantısı</a>}{d.game.sourceUrl && <a className="btn ghost sm" href={d.game.sourceUrl} rel="noopener nofollow" target="_blank">Kaynak kodu</a>}</div>
    {d.game.instructions && <section><h2>Nasıl oynanır</h2><p className="pre">{d.game.instructions}</p></section>}{d.game.description && <section><h2>Açıklama</h2><p className="pre">{d.game.description}</p></section>}{video && <iframe className="player" src={video} title="Tanıtım videosu" allow="fullscreen" loading="lazy" />}
    {d.shots.length > 0 && <ul className="shots">{d.shots.map((s, i) => <li key={s}><img src={`/api/files/${s}`} alt={`Ekran görüntüsü ${i + 1}`} loading="lazy" /></li>)}</ul>}<p className="soft small">{d.members.map((m) => m.name + (m.duty ? ` (${m.duty})` : "")).join(", ")}</p></div>
    <section className="card"><h2>Puanınız</h2>{done || closed ? <div className="stack"><p className={`note ${done ? "good" : "warn"}`}>{done ? "Değerlendirmeniz onaylandı. Değişiklik için organizatörden yeniden açmasını isteyin." : "Jüri süresi doldu."}</p><Scores criteria={criteria} initial={Object.fromEntries(d.scores.map((s) => [s.criterionId, s.score]))} disabled />{d.review?.feedback && <p className="pre">{d.review.feedback}</p>}</div>
      : <CommandForm command="reviews.save" values={{ gameId }} submit="Kaydet"><Scores criteria={criteria} initial={Object.fromEntries(d.scores.map((s) => [s.criterionId, s.score]))} /><Area name="feedback" label="Takıma geri bildirim" hint="Sonuçlar açıklanınca adınız olmadan gösterilir." defaultValue={d.review?.feedback} /><Check name="submit" label="Değerlendirmemi onaylıyorum; sonradan değiştiremem." /></CommandForm>}</section></div></>;
}
