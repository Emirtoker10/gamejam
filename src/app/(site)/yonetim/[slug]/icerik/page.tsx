import { Area, CommandForm, Field } from "@/components/client/form";
import { Action, PageHead } from "@/components/ui";
import { eventPage } from "@/lib/guard";
import { TEMPLATES, type TemplateKey } from "@/lib/mail";
import { CERT_KINDS, type CertKind } from "@/modules/events/commands";
import { manageData } from "@/modules/events/queries";

export const metadata = { title: "SSS ve şablonlar" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event: e, locked } = await eventPage((await params).slug, "event.manage"), d = await manageData(e.id);
  return <fieldset disabled={locked} className="stack loose"><PageHead title="SSS ve şablonlar" />
    <section className="card stack"><h2>Sık sorulan sorular</h2><ul className="list">{d.faqs.map((f) => <li key={f.id} className="row between top"><div><p className="strong">{f.question}</p><p className="pre">{f.answer}</p></div>{!locked && <Action command="faq.delete" values={{ id: f.id }} variant="danger" confirm="Soru silinecek.">Sil</Action>}</li>)}</ul>{!locked && <CommandForm command="faq.save" values={{ eventId: e.id }} submit="Soru ekle" reset><Field name="question" label="Soru" required /><Area name="answer" label="Yanıt" required /></CommandForm>}</section>
    <section className="stack"><h2>E-posta şablonları</h2><p className="soft">Kullanılabilen alanlar: {"{{ad}}, {{etkinlik}}, {{tarih}}, {{sira}}, {{baslik}}, {{metin}}, {{adres}}, {{link}}"}. Bağlantı içeren şablonlarda {"{{link}}"} zorunludur.</p>{(Object.keys(TEMPLATES) as TemplateKey[]).filter((k) => k.startsWith("application_") || k === "announcement" || k === "reminder").map((key) => { const own = d.emailTemplates.find((x) => x.key === key), v = own ?? TEMPLATES[key]; return <details key={key} className="card"><summary>{TEMPLATES[key].label} {own && <span className="badge info">Özelleştirildi</span>}</summary><CommandForm command="templates.saveEmail" values={{ eventId: e.id, key }}><Field name="subject" label="Konu" defaultValue={v.subject} required /><Area name="body" label="Metin" defaultValue={v.body} rows={8} required /></CommandForm></details>; })}</section>
    <section className="stack"><h2>Belge şablonları</h2>{(Object.keys(CERT_KINDS) as CertKind[]).map((kind) => { const v = d.certTemplates.find((x) => x.kind === kind); return <details key={kind} className="card"><summary>{CERT_KINDS[kind]}</summary><CommandForm command="templates.saveCertificate" values={{ eventId: e.id, kind }}><Field name="title" label="Başlık" defaultValue={v?.title ?? CERT_KINDS[kind]} required /><Area name="body" label="Metin" hint="{{etkinlik}} ve ödül belgesinde {{odul}} kullanılabilir" defaultValue={v?.body} required /><Field name="signatory" label="İmza" defaultValue={v?.signatory} /></CommandForm></details>; })}</section></fieldset>;
}
