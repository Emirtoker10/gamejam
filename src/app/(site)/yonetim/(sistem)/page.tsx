import Link from "next/link";
import { CommandForm, Field, Select } from "@/components/client/form";
import { Badge, Empty, PageHead, Table } from "@/components/ui";
import { adminPage } from "@/lib/guard";
import { allEvents } from "@/modules/events/queries";

export const metadata = { title: "Etkinlikler" };
export default async function Page() {
  await adminPage(); const rows = await allEvents();
  return <div className="stack loose"><PageHead title="Etkinlikler" />
    <section className="card"><h2>Yeni etkinlik</h2><CommandForm command="events.create" submit="Taslak oluştur"><div className="cols"><Field name="name" label="Ad" placeholder="Pıtrak Game Jam 2027" required /><Field name="year" label="Yıl" type="number" min={2020} max={2100} defaultValue={new Date().getFullYear()} required /><Select name="copyFromId" label="Ayarları kopyala" hint="Tema, form, ölçüt, kural ve şablonlar" empty="Baştan başla" options={rows.map((e): [string, string] => [e.id, e.name])} /></div></CommandForm></section>
    {rows.length ? <Table caption="Etkinlikler" head={["Etkinlik", "Yıl", "Durum", ""]}>{rows.map((e) => <tr key={e.id}><td className="strong">{e.name}</td><td className="num">{e.year}</td><td><Badge value={e.status} /></td><td><Link className="btn ghost sm" href={`/yonetim/${e.slug}`} aria-label={`${e.name} etkinliğini yönet`}>Yönet</Link></td></tr>)}</Table> : <Empty>Henüz etkinlik yok.</Empty>}</div>;
}
