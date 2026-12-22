import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHead } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { certificatesOf } from "@/modules/identity/queries";

export const metadata: Metadata = { title: "Belgelerim" };
export default async function Page() {
  const rows = await certificatesOf((await requireUser()).id);
  return <><PageHead title="Belgelerim">Her belgenin numarası ve QR kodu herkes tarafından doğrulanabilir.</PageHead>
    {rows.length ? <ul className="list card">{rows.map((c) => <li key={c.id} className="row between"><div><p className="strong">{c.snapshot.title}</p><p className="soft small">{c.snapshot.eventName}, {fmtDate(c.issuedAt)}. <Link href={`/belge/${c.number}`} className="num">{c.number}</Link></p></div>{c.revokedAt ? <span className="badge bad">İptal edildi</span> : <a className="btn ghost sm" href={`/api/certificates/${c.number}`} download>PDF indir</a>}</li>)}</ul> : <Empty>Henüz belgeniz yok. Etkinlik tamamlanıp koşullar sağlandığında burada görünür.</Empty>}</>;
}
