import { CommandForm, Field, Rows, Select } from "@/components/client/form";
import { ThemePreview } from "@/components/client/theme-preview";
import { PageHead } from "@/components/ui";
import { eventPage } from "@/lib/guard";
import { FONTS, SECTIONS } from "@/modules/events/config";

export const metadata = { title: "Tema" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, theme: th, locked } = await eventPage(slug, "event.manage");
  return <><PageHead title="Tema">Her etkinliğin teması ayrı saklanır; burada yaptığınız değişiklik geçmiş etkinlikleri etkilemez.</PageHead><fieldset disabled={locked}><CommandForm command="theme.update" values={{ eventId: e.id }} submit="Temayı kaydet" extra={<a className="btn ghost" href={`/etkinlik/${slug}`} target="_blank">Sayfayı ön izle</a>}>
    <section className="card"><h2>Renk ve yazı</h2><ThemePreview name={e.name} initial={{ ground: th.ground, accent: th.accent, thread: th.thread, font: th.font }} fonts={Object.entries(FONTS)} /></section>
    <section className="card form"><h2>Düzen</h2><Select name="hero" label="Kapak düzeni" defaultValue={th.layout.hero} options={[["weave", "Kamp sahnesi"], ["cover", "Kapak görseli"], ["plain", "Sade"]]} /><p className="legend">Bölümler ve sırası</p><Rows name="sections" fixed columns={[{ key: "on", label: "", type: "check" }]} initial={th.layout.sections.map((s) => ({ ...s, label: SECTIONS[s.key] }))} /></section>
    <section className="card form"><h2>Görseller</h2><p className="soft">Boş bırakılan görsel değişmez.</p><div className="cols">{([["logo", "Logo", th.logoFileId], ["cover", "Kapak", th.coverFileId], ["background", "Arka plan", th.backgroundFileId]] as const).map(([n, label, id]) => <div key={n} className="stack tight"><Field name={n} label={label} type="file" accept="image/png,image/jpeg,image/webp" />{id && <img src={`/api/files/${id}`} alt={`Geçerli ${label.toLocaleLowerCase("tr")}`} style={{ maxHeight: "6rem", width: "auto", borderRadius: 6 }} />}</div>)}</div></section></CommandForm></fieldset></>;
}
