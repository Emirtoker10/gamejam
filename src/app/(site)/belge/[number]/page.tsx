import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Sprite } from "@/components/event/Sprite";
import { one, type Search } from "@/components/ui";
import { db, t } from "@/db/client";
import { fmtDate } from "@/lib/format";
import { makeSprite } from "@/modules/teams/sprite";

export const metadata: Metadata = { title: "Belge doğrulama" };
export default async function Verify({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Search }) {
  const number = decodeURIComponent((await params).number), q = one((await searchParams).no).trim().toUpperCase();
  if (q && /^[\w-]{5,40}$/.test(q)) redirect(`/belge/${q}`);
  const [c] = number === "sorgula" ? [] : await db.select().from(t.certificates).where(eq(t.certificates.number, number));
  return <main id="icerik"><div className="wrap narrow stack loose"><h1>Belge doğrulama</h1>
    {number !== "sorgula" && (c ? <section className="card stack"><p className={`note ${c.revokedAt ? "bad" : "good"}`} role="status">{c.revokedAt ? `Bu belge ${fmtDate(c.revokedAt)} tarihinde iptal edildi, geçersizdir.` : "Bu belge geçerlidir."}</p>
      <div className="row top"><Sprite className="avatar" sprite={makeSprite(`${c.number}:0`, [c.snapshot.accent, c.snapshot.thread], c.snapshot.ground)} /><div><p className="strong">{c.snapshot.name}</p><p>{c.snapshot.title}</p><p className="soft">{c.snapshot.eventName}, {fmtDate(c.issuedAt)}</p><p className="soft num">{c.number}</p></div></div></section> : <p className="note bad">Bu numarayla kayıtlı belge yok.</p>)}
    <form action="/belge/sorgula" className="form inline"><div className="field"><label htmlFor="no">Belge numarası</label><input id="no" name="no" placeholder="BAUN-2026-XXXXX-XXXXX" required /></div><button className="btn">Doğrula</button></form></div></main>;
}
