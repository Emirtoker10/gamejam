"use client";
import Link from "next/link";
import { CommandForm, Field } from "./form";
import { useHashToken } from "./widgets";

/** Bağlantı tek başına oturum açmaz; düğmeye basılması gerekir. E-posta tarayıcılarının ön yüklemesi bağlantıyı tüketemez. */
export function TokenForm({ mode, next }: { mode: "magic" | "password"; next: string }) {
  const token = useHashToken();
  if (token === null) return <p className="soft">Bağlantı okunuyor…</p>;
  if (!token) return <div className="stack"><p className="note warn">Bu sayfa e-postanızdaki bağlantıyla açılır.</p><Link href="/giris">Giriş sayfasına git</Link></div>;
  return mode === "magic" ? <CommandForm command="auth.consumeLink" values={{ token, next }} submit="Devam et"><p>E-posta adresiniz doğrulandı sayılacak ve oturumunuz açılacak.</p></CommandForm>
    : <CommandForm command="auth.setPassword" values={{ token, next }} submit="Parolayı kaydet"><Field name="password" label="Yeni parola" type="password" autoComplete="new-password" hint="En az 10 karakter; harfin yanında rakam ya da simge." required /></CommandForm>;
}
