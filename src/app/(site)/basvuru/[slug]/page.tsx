import { uploadMb } from "@/lib/env";
import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { Area, Check, CommandForm, Field, Select } from "@/components/client/form";
import { Action, Badge } from "@/components/ui";
import { db, t } from "@/db/client";
import { isStudentEmail, studentDomains } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import { publicPage } from "@/lib/guard";
import { facultyList, profileOf } from "@/modules/identity/queries";

export const metadata: Metadata = { title: "Başvuru" };
const GRADES: [string, string][] = [["0", "Hazırlık"], ...[1, 2, 3, 4, 5, 6].map((g): [string, string] => [String(g), `${g}. sınıf`])];

export default async function Apply({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, user } = await publicPage(slug), now = new Date();
  const open = e.status === "published" && e.applyOpensAt && e.applyClosesAt && e.applyOpensAt <= now && e.applyClosesAt > now;
  const head = <header className="stack tight"><p><Link href={`/etkinlik/${slug}`}>{e.name}</Link></p><h1>Başvuru</h1></header>;
  if (!user || !isStudentEmail(user.email)) return <Page>{head}
    {!open && <p className="note warn">{e.applyOpensAt && e.applyOpensAt > now ? `Başvurular ${fmtDateTime(e.applyOpensAt)} tarihinde açılıyor.` : "Yeni başvuru alınmıyor. Başvurduysanız durumunuzu görmek için giriş yapın."}</p>}
    <section className="card stack"><h2>Üniversite e-postanı doğrula</h2><p>Başvurular yalnızca BAÜN öğrencilerine açık. Öğrenci numaranla açılan @{studentDomains()[0]} adresine tek kullanımlık bir bağlantı göndereceğiz. Aynı adresle geri dönüp başvurunu güncelleyebilirsin.</p>{user && <p className="note warn">Şu an {user.email} ile giriş yaptınız; bu adresle başvurulamaz.</p>}
      <CommandForm command="auth.requestLink" values={{ next: `/basvuru/${slug}` }} submit="Bağlantı gönder"><Field name="email" label="Üniversite e-postası" type="email" autoComplete="email" placeholder={`202612345678@${studentDomains()[0]}`} required /></CommandForm></section></Page>;

  const [[mine], fields, faculties, me] = await Promise.all([
    db.select({ a: t.applications, inv: t.invitations, file: t.files.name }).from(t.applications).leftJoin(t.invitations, eq(t.invitations.applicationId, t.applications.id)).leftJoin(t.files, eq(t.files.id, t.applications.transcriptFileId)).where(and(eq(t.applications.eventId, e.id), eq(t.applications.userId, user.id))),
    db.select().from(t.formFields).where(and(eq(t.formFields.eventId, e.id), eq(t.formFields.isEnabled, true))).orderBy(asc(t.formFields.position)), facultyList(true), profileOf(user.id),
  ]);
  const a = mine?.a, inv = mine?.inv, editable = open && (!a || a.status === "submitted" || a.status === "withdrawn");
  return <Page>{head}
    {a && <section className="card stack"><div className="row between"><h2>Durumun</h2><Badge value={a.status} text={{ submitted: "Değerlendiriliyor", accepted: "Kabul edildin", reserve: `Yedek listede, ${a.reserveRank}. sıra`, rejected: "Bu kez yer açamadık", withdrawn: "Geri çekildi" }[a.status]} /></div>
      {inv?.status === "pending" && inv.expiresAt > now && <><p>Yerini korumak için katılımını <strong>{fmtDateTime(inv.expiresAt)}</strong> tarihine kadar onayla.</p><div className="row"><CommandForm command="invitations.respond" values={{ invitationId: inv.id, accept: "1" }} submit="Katılıyorum" /><CommandForm command="invitations.respond" values={{ invitationId: inv.id, accept: "" }} submit="Katılamıyorum" variant="ghost" confirm="Yerin sıradaki yedek adaya verilecek. Bu işlem geri alınamaz." /></div></>}
      {inv && inv.status === "pending" && inv.expiresAt <= now && <p className="note bad">Davetin süresi {fmtDateTime(inv.expiresAt)} tarihinde doldu.</p>}
      {inv?.status === "accepted" && <p><Link className="btn" href={`/panel/${slug}`}>Etkinlik alanına git</Link></p>}{inv?.status === "declined" && <p>Daveti reddettin.</p>}{inv?.status === "expired" && <p className="note bad">Davetin süresi doldu.</p>}
      {a.status === "rejected" && <p>Sonraki etkinliğe yeniden başvurduğunda önceki başvurun öncelik sağlar.</p>}
      <p className="soft small">Son güncelleme: {fmtDateTime(a.updatedAt)}. Öğrenci doğrulaması: <Badge value={a.studentStatus} /></p>
      {["submitted", "reserve"].includes(a.status) && <Action command="applications.withdraw" values={{ applicationId: a.id }} variant="danger" confirm="Başvurun geri çekilecek. Süre dolmadan yeniden başvurabilirsin.">Başvurumu geri çek</Action>}</section>}
    {editable ? <section className="card"><h2>{a ? "Bilgilerini güncelle" : "Bilgilerin"}</h2>
      <CommandForm command="applications.submit" values={{ eventId: e.id }} submit={a ? "Güncelle" : "Başvuruyu gönder"}>
        <Field name="fullName" label="Ad soyad" autoComplete="name" defaultValue={a?.fullName ?? (me.name === "Ziyaretçi" ? "" : me.name)} required />
        <div className="cols"><Field name="studentNo" label="Öğrenci numarası" inputMode="numeric" defaultValue={a?.studentNo} required /><Field name="phone" label="Telefon" type="tel" autoComplete="tel" defaultValue={a?.phone ?? me.phone ?? ""} placeholder="05xx xxx xx xx" required /></div>
        <Field name="emailShown" label="E-posta" value={user.email} readOnly hint="Doğruladığın adres" />
        <Select name="departmentId" label="Fakülte ve bölüm" empty="Seçin" defaultValue={a?.departmentId ?? ""} options={faculties.filter((f) => f.isActive).flatMap((f) => f.departments.map((d): [string, string] => [d.id, `${f.name} / ${d.name}`]))} required />
        <div className="cols"><Select name="grade" label="Sınıf" empty="Seçin" defaultValue={a ? String(a.grade) : ""} options={GRADES} required /><Field name="gpa" label="Genel not ortalaması" inputMode="decimal" placeholder="Örn. 3,12" defaultValue={a ? String(a.gpa).replace(".", ",") : ""} hint="4 üzerinden" required /></div>
        <Select name="category" label="Kategori" empty="Seçin" defaultValue={a?.category ?? ""} options={[["programmer", "Programcı"], ["designer", "Tasarımcı"]]} required />
        <Field name="transcript" label="Transkript" type="file" accept="application/pdf" hint={mine?.file ? `Yüklü dosya: ${mine.file}. Değiştirmek istemiyorsan boş bırak.` : `PDF, en fazla ${uploadMb(10)} MB. Yalnızca organizatörler görür.`} required={!mine?.file} />
        {fields.map((f) => { const p = { name: `answers.${f.key}`, label: f.label, hint: f.hint || undefined, required: f.isRequired, defaultValue: a?.answers[f.key] ?? "" };
          return f.type === "textarea" ? <Area key={f.id} {...p} maxLength={3000} /> : f.type === "select" ? <Select key={f.id} {...p} empty="Seçin" options={f.options.map((o): [string, string] => [o, o])} /> : f.type === "checkbox" ? <Check key={f.id} name={p.name} label={f.label} defaultChecked={a?.answers[f.key] === "on"} /> : <Field key={f.id} {...p} type={f.type === "url" ? "url" : "text"} />; })}
        <Check name="consent" label={<>Bilgilerimin <Link href="/kvkk" target="_blank">aydınlatma metnindeki</Link> amaçlarla işlenmesini kabul ediyorum.</>} defaultChecked={Boolean(a)} />
      </CommandForm></section> : !a && <p className="note warn">{e.applyOpensAt && e.applyOpensAt > now ? `Başvurular ${fmtDateTime(e.applyOpensAt)} tarihinde açılıyor.` : "Bu etkinliğin başvuruları kapandı."}</p>}
  </Page>;
}
const Page = ({ children }: { children: React.ReactNode }) => <main id="icerik"><div className="wrap narrow stack loose">{children}</div></main>;
