import type { Metadata } from "next";
import { Area, CommandForm, Field } from "@/components/client/form";
import { Action, PageHead } from "@/components/ui";
import { fmtShort } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { profileOf, sessionsOf } from "@/modules/identity/queries";

export const metadata: Metadata = { title: "Profil ve güvenlik" };
const device = (ua: string | null) => { const u = ua ?? ""; const b = /Edg/.test(u) ? "Edge" : /Chrome/.test(u) ? "Chrome" : /Firefox/.test(u) ? "Firefox" : /Safari/.test(u) ? "Safari" : "Tarayıcı"; const os = /Android/.test(u) ? "Android" : /iPhone|iPad/.test(u) ? "iOS" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "macOS" : /Linux/.test(u) ? "Linux" : ""; return [b, os].filter(Boolean).join(", "); };
export default async function Page() {
  const user = await requireUser(), [p, sessions] = await Promise.all([profileOf(user.id), sessionsOf(user.id)]);
  return <div className="stack loose"><PageHead title="Profil ve güvenlik" action={<Action command="auth.logout" values={{}}>Çıkış yap</Action>}>{p.email}</PageHead>
    <section className="card"><h2>Profil</h2><CommandForm command="profile.update"><div className="cols"><Field name="name" label="Ad soyad" defaultValue={p.name} autoComplete="name" required /><Field name="title" label="Unvan" defaultValue={p.title ?? ""} placeholder="Örn. Oyun geliştirici" /></div>
      <Field name="phone" label="Telefon" type="tel" defaultValue={p.phone ?? ""} hint="Genel sayfalarda gösterilmez." /><Area name="bio" label="Hakkında" defaultValue={p.bio ?? ""} maxLength={1000} />
      <div className="cols"><Field name="githubUrl" label="GitHub" type="url" defaultValue={p.githubUrl ?? ""} /><Field name="portfolioUrl" label="Portfolyo" type="url" defaultValue={p.portfolioUrl ?? ""} /></div><Field name="avatar" label="Fotoğraf" type="file" accept="image/png,image/jpeg,image/webp" /></CommandForm></section>
    <section className="card"><h2>{p.passwordHash ? "Parola değiştir" : "Parola belirle"}</h2><CommandForm command="auth.changePassword" submit="Parolayı kaydet" reset>{p.passwordHash && <Field name="current" label="Mevcut parola" type="password" autoComplete="current-password" required />}<Field name="password" label="Yeni parola" type="password" autoComplete="new-password" hint="En az 10 karakter; harf ve rakam ya da simge" required /></CommandForm></section>
    <section className="card"><h2>Açık oturumlar</h2><ul className="list">{sessions.map((s) => <li key={s.id} className="row between"><span>{device(s.userAgent)} <span className="soft small">son kullanım {fmtShort(s.lastSeenAt)}</span></span>{s.id === user.sessionId ? <span className="badge">Bu cihaz</span> : <Action command="auth.revokeSession" values={{ sessionId: s.id }}>Kapat</Action>}</li>)}</ul></section>
    <section className="card"><h2>Hesabımı sil</h2><p className="prose" style={{ marginBottom: "1rem" }}>Adınız, iletişim bilgileriniz, başvurularınız ve transkriptiniz kalıcı olarak silinir. Bu işlem geri alınamaz.</p><CommandForm command="profile.erase" submit="Hesabımı sil" variant="danger" confirm="Kişisel verileriniz kalıcı olarak silinecek."><Field name="confirm" label="Onaylamak için SİL yazın" autoComplete="off" required /></CommandForm></section></div>;
}
