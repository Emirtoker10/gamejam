import { Check, CommandForm, Field } from "@/components/client/form";
import { Action, Empty, one, PageHead, pageNo, Pager, Table, type Search } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { adminPage } from "@/lib/guard";
import { listUsers } from "@/modules/identity/queries";

export const metadata = { title: "Kullanıcılar" };
export default async function Page({ searchParams }: { searchParams: Search }) {
  const me = await adminPage(), sp = await searchParams, q = one(sp.q).slice(0, 80), page = pageNo(sp.sayfa), { rows, count } = await listUsers(q, page);
  return <div className="stack loose"><PageHead title="Kullanıcılar">{count} hesap. Etkinlik görevleri, ilgili etkinliğin Ekip sayfasından verilir.</PageHead>
    <details className="card"><summary>Hesap aç</summary><CommandForm command="users.create" submit="Aç ve bağlantı gönder" reset><div className="cols"><Field name="name" label="Ad soyad" required /><Field name="email" label="E-posta" type="email" required /></div><Check name="isAdmin" label="Sistem yöneticisi olsun" /></CommandForm></details>
    <form className="form inline" role="search"><div className="field"><label htmlFor="q">Ad ya da e-posta</label><input id="q" name="q" type="search" defaultValue={q} /></div><button className="btn ghost">Ara</button></form>
    {rows.length ? <Table caption="Kullanıcılar" head={["Kişi", "Kayıt", "Durum", "İşlem"]}>{rows.map((u) => <tr key={u.id}><td><span className="strong">{u.name}</span><br /><span className="soft small break">{u.email}</span></td><td className="nowrap">{fmtDate(u.createdAt)}</td><td>{u.anonymizedAt ? <span className="badge">Verisi silindi</span> : <><span className={`badge ${u.isActive ? "good" : "bad"}`}>{u.isActive ? "Etkin" : "Pasif"}</span> {u.isAdmin && <span className="badge info">Yönetici</span>}</>}</td>
      <td>{u.anonymizedAt || u.id === me.id ? "—" : <div className="row"><Action command="users.setFlags" values={{ userId: u.id, isActive: u.isActive ? "" : "1", isAdmin: u.isAdmin ? "1" : "" }} variant={u.isActive ? "danger" : "ghost"} confirm={u.isActive ? `${u.name} pasifleştirilecek ve tüm oturumları kapanacak.` : undefined}>{u.isActive ? "Pasifleştir" : "Etkinleştir"}</Action><Action command="users.setFlags" values={{ userId: u.id, isActive: u.isActive ? "1" : "", isAdmin: u.isAdmin ? "" : "1" }} confirm={u.isAdmin ? `${u.name} artık sistem yöneticisi olmayacak.` : `${u.name} tüm etkinlikleri yönetebilecek.`}>{u.isAdmin ? "Yöneticiliği al" : "Yönetici yap"}</Action><Action command="users.erase" values={{ userId: u.id }} variant="danger" confirm={`${u.name} adlı kişinin kişisel verileri kalıcı olarak silinecek. Geri alınamaz.`}>Verisini sil</Action></div>}</td></tr>)}</Table> : <Empty>Eşleşen hesap yok.</Empty>}
    <Pager page={page} count={count} size={30} params={{ q }} /></div>;
}
