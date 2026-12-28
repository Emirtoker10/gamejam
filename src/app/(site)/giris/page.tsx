import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CommandForm, Field } from "@/components/client/form";
import { one, type Search } from "@/components/ui";
import { env } from "@/lib/env";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Giriş" };
export default async function Login({ searchParams }: { searchParams: Search }) {
  const next = one((await searchParams).devam);
  if (await currentUser()) redirect(/^\/(?![/\\])/.test(next) ? next : "/panel");
  return <main id="icerik"><div className="wrap stack loose"><h1>Giriş</h1><div className="split" style={{ gridTemplateColumns: undefined }}>
    <section className="card"><h2>Parolayla</h2><CommandForm command="auth.login" values={{ next }} submit="Giriş yap" extra={<Link href="/giris/unuttum">Parolamı unuttum</Link>}><Field name="email" label="E-posta" type="email" autoComplete="username" required /><Field name="password" label="Parola" type="password" autoComplete="current-password" required /></CommandForm></section>
    <section className="card"><h2>E-posta bağlantısıyla</h2><p className="soft" style={{ marginBottom: "1rem" }}>Başvuru yapacaklar ve oy verecekler için: parola gerekmez. Başvuru için üniversite e-postanı yaz.</p><CommandForm command="auth.requestLink" values={{ next }} submit="Bağlantı gönder" variant=""><Field name="email" label="E-posta" type="email" autoComplete="email" required /></CommandForm>
      {!env.SMTP_URL && <p className="note" style={{ marginTop: "1rem" }}>{env.APP_ENV === "production" ? "Bu sitede e-posta gönderimi henüz açık değil; bağlantı e-postası ulaşmaz. Parolayla giriş yapın." : <>Geliştirme ortamı: e-postalar gönderilmez, <code>{env.MAIL_DIR}</code> klasörüne yazılır.</>}</p>}</section></div></div></main>;
}
