import Link from "next/link";
import { eq, desc } from "drizzle-orm";
import { CommandForm, Field } from "@/components/client/form";
import { Action, Empty, PageHead, Table } from "@/components/ui";
import { db, t } from "@/db/client";
import { fmtDate } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { eligible } from "@/modules/certificates/commands";

export const metadata = { title: "Belgeler" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event: e, locked } = await eventPage(slug, "certificates.manage"), [rows, { list, skipped }] = await Promise.all([db.select().from(t.certificates).where(eq(t.certificates.eventId, e.id)).orderBy(desc(t.certificates.issuedAt), t.certificates.number), eligible(db, e.id)]);
  const has = new Set(rows.map((c) => `${c.userId}:${c.kind}:${c.awardId ?? ""}`)), due = list.filter((c) => !has.has(`${c.userId}:${c.kind}:${c.awardId ?? ""}`)).length;
  return <div className="stack loose"><PageHead title="Belgeler">Metinler <Link href={`/yonetim/${slug}/icerik`}>şablonlardan</Link> gelir; verilen belge şablon değişse de aynı kalır.</PageHead>
    {!locked && <section className="card stack"><h2>Belge ver</h2><p>{due ? `${due} belge verilmeye hazır.` : "Koşulu sağlayan herkesin belgesi verildi."}</p>{due > 0 && <Action command="certificates.issue" values={{ eventId: e.id }} variant="primary" confirm={`${due} belge tanımlanacak ve sahiplerine bildirilecek.`}>Belgeleri ver</Action>}{skipped.length > 0 && <details><summary>Koşulu sağlamayanlar ({skipped.length})</summary><ul>{skipped.map((s) => <li key={s.name}>{s.name}: {s.why}</li>)}</ul></details>}</section>}
    {rows.length ? <Table caption="Belgeler" head={["Kişi", "Belge", "Numara", "Tarih", "İşlem"]}>{rows.map((c) => <tr key={c.id}><td className="strong">{c.snapshot.name}</td><td>{c.snapshot.title}</td><td className="num nowrap"><Link href={`/belge/${c.number}`}>{c.number}</Link></td><td className="nowrap">{fmtDate(c.issuedAt)}</td><td>{c.revokedAt ? <><span className="badge bad">İptal</span><p className="soft small">{c.revokeReason}</p></> : <div className="stack tight"><a href={`/api/certificates/${c.number}`} download>PDF</a><details><summary className="small">İptal et</summary><CommandForm command="certificates.revoke" values={{ certificateId: c.id }} submit="İptal et" variant="danger" small confirm="Belge geçersiz olacak ve doğrulama sayfasında iptal görünecek."><Field name="reason" label="Gerekçe" required /></CommandForm></details></div>}</td></tr>)}</Table> : <Empty>Henüz belge verilmedi.</Empty>}</div>;
}
