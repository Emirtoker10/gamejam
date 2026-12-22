import { Area, Check, CommandForm, Field, Select } from "@/components/client/form";
import { Action, PageHead } from "@/components/ui";
import { eventPage } from "@/lib/guard";
import { manageData } from "@/modules/events/queries";

export const metadata = { title: "Başvuru formu" };
const TYPES: [string, string][] = [["text", "Kısa yazı"], ["textarea", "Uzun yazı"], ["url", "Bağlantı"], ["number", "Sayı"], ["select", "Seçim listesi"], ["checkbox", "Onay kutusu"]];
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event: e, locked } = await eventPage((await params).slug, "event.manage"), { fields } = await manageData(e.id);
  const form = (f?: (typeof fields)[number]) => <CommandForm command="form.saveField" values={{ eventId: e.id, id: f?.id }} submit={f ? "Kaydet" : "Alan ekle"} reset={!f}><div className="cols"><Field name="label" label="Alan adı" defaultValue={f?.label} required /><Select name="type" label="Tür" defaultValue={f?.type ?? "text"} options={TYPES} /></div><Field name="hint" label="Yardım metni" defaultValue={f?.hint} /><Area name="options" label="Seçenekler" hint="Yalnızca seçim listesi için; her satıra bir seçenek" defaultValue={f?.options.join("\n")} rows={3} /><Check name="isRequired" label="Zorunlu" defaultChecked={f?.isRequired} /><Check name="isEnabled" label="Formda göster" defaultChecked={f?.isEnabled ?? true} /></CommandForm>;
  return <div className="stack loose"><PageHead title="Başvuru formu">Ad soyad, öğrenci numarası, telefon, e-posta, fakülte, bölüm, sınıf, not ortalaması, kategori ve transkript her formda zorunludur. Buradan ek alan tanımlayın.</PageHead>
    {fields.map((f) => <details key={f.id} className="card"><summary>{f.label} <span className="soft small">{TYPES.find((x) => x[0] === f.type)?.[1]}{f.isRequired && ", zorunlu"}{!f.isEnabled && ", gizli"}</span></summary>{!locked && <div className="stack">{form(f)}<Action command="form.deleteField" values={{ id: f.id }} variant="danger" confirm={`“${f.label}” alanı formdan silinecek.`}>Alanı sil</Action></div>}</details>)}
    {!locked && <section className="card"><h2>Yeni alan</h2>{form()}</section>}</div>;
}
