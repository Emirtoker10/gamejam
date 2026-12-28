import { uploadMb } from "@/lib/env";
import Link from "next/link";
import { Area, CommandForm, Field } from "@/components/client/form";
import { Countdown, GameFrame } from "@/components/client/widgets";
import { Action, Badge, Empty, PageHead, Table } from "@/components/ui";
import { fmtDateTime, fmtShort, fmtSize } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { deadlineFor } from "@/modules/jam/commands";
import { playUrl } from "@/modules/jam/play";
import { feedbackForGame } from "@/modules/jury/queries";
import { myTeam, teamSpace } from "@/modules/teams/queries";

export const metadata = { title: "Oyun teslimi" };
const IMG = "image/png,image/jpeg,image/webp";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, user, locked } = await eventPage(slug, "participate"), id = await myTeam(e.id, user.id), d = id ? await teamSpace(id) : null;
  if (!d) return <><PageHead title="Oyun teslimi" /><Empty>Teslim için önce bir takımda olmalısın.</Empty></>;
  const now = new Date(), g = d.game, end = deadlineFor(e, d.team), started = Boolean(e.jamStartsAt && e.jamStartsAt <= now), open = !locked && started && Boolean(end && end > now), v = { teamId: d.team.id }, playable = g?.versions.find((x) => x.v.playKey), feedback = g ? await feedbackForGame(g.id) : [];
  return <div className="stack loose"><PageHead title="Oyun teslimi">{g ? <><Badge value={g.status} text={{ draft: "Künye hazır, sürüm yok", submitted: "Teslim edildi", published: "Yayında" }[g.status]} /> {g.status === "published" && <Link href={`/etkinlik/${slug}/oyun/${g.slug}`}>Genel sayfayı aç</Link>}</> : null}</PageHead>
    {!started ? <p className="note">Teslimler yarışma başlayınca açılır{e.jamStartsAt && `: ${fmtDateTime(e.jamStartsAt)}`}.</p> : open ? <section className="card stack"><h2>Teslime kalan süre</h2><Countdown to={end!.toISOString()} serverNow={+now} /></section> : <p className="note warn">Teslim süresi {fmtDateTime(end)} tarihinde doldu. Kayıtlar yalnızca görüntülenebilir.</p>}
    {open && <section className="card"><h2>Oyun künyesi</h2><CommandForm command="games.save" values={v} submit="Künyeyi kaydet"><Field name="title" label="Oyun adı" defaultValue={g?.title} required /><Area name="description" label="Açıklama" defaultValue={g?.description} /><div className="cols"><Field name="genre" label="Tür" defaultValue={g?.genre} /><Field name="engine" label="Oyun motoru" defaultValue={g?.engine} /></div><Field name="technologies" label="Teknolojiler" defaultValue={g?.technologies} /><Area name="instructions" label="Nasıl oynanır" defaultValue={g?.instructions} />
      <div className="cols"><Field name="videoUrl" label="Tanıtım videosu" type="url" defaultValue={g?.videoUrl ?? ""} hint="YouTube ya da Vimeo sayfada oynar" /><Field name="sourceUrl" label="Kaynak kodu" type="url" defaultValue={g?.sourceUrl ?? ""} /><Field name="downloadUrl" label="İndirme sayfası" type="url" defaultValue={g?.downloadUrl ?? ""} /></div><Field name="cover" label="Kapak görseli" type="file" accept={IMG} /><div className="cols">{[1, 2, 3, 4].map((n) => <Field key={n} name={`shot${n}`} label={`${n}. ekran görüntüsü`} type="file" accept={IMG} />)}</div></CommandForm></section>}
    {open && g && <section className="card"><h2>Yeni sürüm teslim et</h2><CommandForm command="games.submitVersion" values={v} submit="Sürümü gönder" reset><Field name="file" label="Oyun paketi (ZIP)" type="file" accept=".zip" hint={`En fazla ${uploadMb(100)} MB. Kökünde index.html olan HTML5 paketleri tarayıcıda oynanır.`} /><Field name="downloadUrl" label="ya da indirme bağlantısı" type="url" /><Area name="notes" label="Sürüm notu" /></CommandForm></section>}
    {g && g.versions.length > 0 && <section className="stack"><h2>Sürümler</h2><p className="soft">Jüri, seçtiğiniz nihai sürümü görür. Seçim yapmazsanız son sürüm geçerlidir.</p><Table caption="Sürümler" head={["Sürüm", "Tarih", "Paket", "Not", "Nihai"]}>{g.versions.map(({ v: x, by, size }, i) => <tr key={x.id}><td className="num strong">{x.number}</td><td>{fmtShort(x.submittedAt)}<br /><span className="soft small">{by}</span></td><td>{x.fileId ? <a href={`/api/versions/${x.id}`} download>ZIP, {fmtSize(size ?? 0)}</a> : <a href={x.downloadUrl!} rel="noopener nofollow" target="_blank">Bağlantı</a>}{x.playKey && <span className="badge good">Tarayıcıda oynanır</span>}</td><td className="pre">{x.notes}</td><td>{g.finalVersionId === x.id ? <Badge value="done" text="Nihai sürüm" /> : open ? <Action command="games.finalize" values={{ versionId: x.id }}>Nihai yap</Action> : !g.finalVersionId && i === 0 ? <Badge value="done" text="Son sürüm" /> : null}</td></tr>)}</Table></section>}
    {playable && <section className="stack"><h2>Tarayıcıda dene</h2><GameFrame src={playUrl(playable.v.id)} title={g!.title} /></section>}
    {feedback.some((f) => f.feedback) && <section className="stack"><h2>Jüri geri bildirimi</h2><ul className="list card">{feedback.filter((f) => f.feedback).map((f, i) => <li key={i} className="pre">{f.feedback}</li>)}</ul></section>}</div>;
}
