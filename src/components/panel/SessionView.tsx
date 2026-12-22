import { CommandForm, Field, Select } from "@/components/client/form";
import { QrPanel } from "@/components/client/widgets";
import { Action, Badge, Table } from "@/components/ui";
import { fmtShort, fmtTime } from "@/lib/format";
import type { sessionDetail } from "@/modules/trainings/queries";

const STATUS: [string, string][] = [["present", "Katıldı"], ["late", "Geç"], ["excused", "Mazeretli"], ["absent", "Devamsız"]];
/** Manuel yoklama + süreli QR. Eğitmen ve organizatör aynı bileşeni kullanır. */
export function SessionView({ d, locked }: { d: NonNullable<Awaited<ReturnType<typeof sessionDetail>>>; locked: boolean }) {
  const open = Boolean(d.session.qrOpenUntil && d.session.qrOpenUntil > new Date()), missing = d.people.filter((p) => !p.status).length;
  return <div className="stack loose">
    {!locked && <section className="card stack"><h2>QR yoklama</h2>{open ? <><QrPanel sessionId={d.session.id} /><p className="soft small">Kod düzenli yenilenir; ekran görüntüsü kısa sürede geçersiz olur. Kapanış {fmtTime(d.session.qrOpenUntil)}.</p><Action command="attendance.closeQr" values={{ sessionId: d.session.id }}>QR yoklamayı kapat</Action></> : <CommandForm command="attendance.openQr" values={{ sessionId: d.session.id }} submit="QR yoklamayı aç" inline><Field name="minutes" label="Açık kalacağı süre (dakika)" type="number" min={1} max={240} defaultValue={15} required /></CommandForm>}</section>}
    <section className="stack"><div className="row between"><h2>Katılımcılar</h2>{!locked && missing > 0 && <Action command="attendance.markRest" values={{ sessionId: d.session.id }} confirm={`İşaretlenmemiş ${missing} kişi devamsız yazılacak.`}>Kalanları devamsız yaz</Action>}</div>
      <Table caption="Yoklama" head={["Katılımcı", "Durum", "Kayıt", ...(locked ? [] : ["Değiştir"])]}>{d.people.map((p) => <tr key={p.userId}><td className="strong">{p.name}</td><td><Badge value={p.status} />{p.note && <p className="soft small">{p.note}</p>}</td><td className="soft small nowrap">{p.at ? `${p.method === "qr" ? "QR" : "Elle"}, ${fmtTime(p.at)}` : "—"}</td>{!locked && <td><CommandForm command="attendance.mark" values={{ sessionId: d.session.id, userId: p.userId }} submit="Kaydet" inline small variant="ghost" label={`${p.name} yoklaması`}><Select name="status" label="Durum" defaultValue={p.status ?? "present"} options={STATUS} /><Field name="note" label="Not" /></CommandForm></td>}</tr>)}</Table></section>
    {d.history.length > 0 && <details className="card"><summary>Değişiklik geçmişi</summary><ul className="list small">{d.history.map(({ h, name, by }) => <li key={h.id}>{fmtShort(h.at)}: {name}, {h.oldStatus ? `${STATUS.find((s) => s[0] === h.oldStatus)?.[1]} → ` : ""}{STATUS.find((s) => s[0] === h.newStatus)?.[1]}. {by ?? "QR"}{h.note && ` (${h.note})`}</li>)}</ul></details>}</div>;
}
