import type { Metadata } from "next";
import { CommandForm, Field } from "@/components/client/form";
export const metadata: Metadata = { title: "Parola sıfırlama" };
export default function Forgot() { return <main id="icerik"><div className="wrap narrow stack"><h1>Parola sıfırlama</h1><p>Hesabınızın e-postasını yazın, size bir saat geçerli bir bağlantı gönderelim.</p><div className="card"><CommandForm command="auth.requestReset" submit="Bağlantı gönder"><Field name="email" label="E-posta" type="email" autoComplete="email" required /></CommandForm></div></div></main>; }
