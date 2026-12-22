import { CommandForm, Field, Select } from "@/components/client/form";
import { Action, PageHead, Table } from "@/components/ui";
import { eventPage } from "@/lib/guard";
import { ROLE_LABELS } from "@/lib/permissions";
import { manageData } from "@/modules/events/queries";
import { label } from "@/modules/reports/labels";

export const metadata = { title: "Ekip" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { event: e, locked } = await eventPage((await params).slug, "event.manage"), { members } = await manageData(e.id), staff = members.filter((m) => m.role !== "participant" && m.isActive), people = members.filter((m) => m.role === "participant");
  return <div className="stack loose"><PageHead title="Ekip">Görevler bu etkinlikle sınırlıdır; bir kişi birden fazla görev alabilir.</PageHead>
    {!locked && <section className="card"><h2>Görev ver</h2><CommandForm command="members.add" values={{ eventId: e.id }} submit="Ekle" reset><div className="cols"><Field name="name" label="Ad soyad" required /><Field name="email" label="E-posta" type="email" hint="Hesabı yoksa açılır ve bağlantı gönderilir" required /><Select name="role" label="Görev" options={(["organizer", "instructor", "assistant", "jury"] as const).map((r) => [r, ROLE_LABELS[r]])} /></div></CommandForm></section>}
    <Table caption="Görevliler" head={["Kişi", "Görev", ...(locked ? [] : ["İşlem"])]}>{staff.map((m) => <tr key={m.userId + m.role}><td><span className="strong">{m.name}</span><br /><span className="soft small">{m.email}</span></td><td>{ROLE_LABELS[m.role]}</td>{!locked && <td><Action command="members.remove" values={{ eventId: e.id, userId: m.userId, role: m.role }} variant="danger" confirm={`${m.name} adlı kişinin ${ROLE_LABELS[m.role].toLocaleLowerCase("tr")} görevi kaldırılacak.`}>Kaldır</Action></td>}</tr>)}</Table>
    <section className="stack"><h2>Katılımcılar ({people.filter((p) => p.isActive).length})</h2><Table caption="Katılımcılar" head={["Kişi", "Kategori", ...(locked ? [] : ["Etkinlikten ayır"])]}>{people.map((m) => <tr key={m.userId}><td><span className="strong">{m.name}</span><br /><span className="soft small">{m.email}</span></td><td>{label(m.category)}</td>{!locked && <td>{m.isActive ? <CommandForm command="participants.remove" values={{ eventId: e.id, userId: m.userId }} submit="Ayır" variant="danger" small inline confirm={`${m.name} etkinlikten ve takımından ayrılacak; yeri sıradaki yedeğe açılacak.`}><Field name="reason" label="Gerekçe" required /></CommandForm> : <span className="badge">Ayrıldı</span>}</td>}</tr>)}</Table></section></div>;
}
