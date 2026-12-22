import Link from "next/link";
import type { NavItem } from "@/components/client/widgets";
import { Badge } from "@/components/ui";
import { Shell } from "@/components/ui/Shell";
import { eventPage } from "@/lib/guard";

export default async function ManageLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event } = await eventPage(slug, "event.manage"), b = `/yonetim/${slug}`, l = (path: string, label: string): NavItem => ({ href: `${b}${path}`, label });
  const items: NavItem[] = [l("", "Özet"), { group: "Kurulum" }, l("/ayarlar", "Bilgi ve tarihler"), l("/kurallar", "Kurallar ve ölçütler"), l("/tema", "Tema"), l("/form", "Başvuru formu"), l("/icerik", "SSS ve şablonlar"), l("/ekip", "Ekip"),
    { group: "Kamp" }, l("/basvurular", "Başvurular"), l("/egitimler", "Eğitimler"), l("/yoklama", "Yoklama"), l("/ucretler", "Ücret ve hakediş"), { group: "Yarışma" }, l("/takimlar", "Takımlar"), l("/yarisma", "Tema, süre, teslim"), l("/juri", "Jüri ve sonuç"), l("/belgeler", "Belgeler"),
    { group: "Organizasyon" }, l("/butce", "Bütçe ve sponsor"), l("/organizasyon", "Görev ve kaynak"), l("/medya", "Medya denetimi"), l("/duyurular", "Duyurular"), l("/epostalar", "E-postalar"), l("/raporlar", "Raporlar"), l("/kayitlar", "İşlem kayıtları")];
  return <><div className="wrap row between" style={{ paddingTop: "1rem" }}><p className="row"><Link href={`/etkinlik/${slug}`} className="strong">{event.name}</Link><Badge value={event.status} /></p><Link href={`/panel/${slug}`}>Etkinlik alanı</Link></div><Shell items={items} label="Yönetim menüsü">{children}</Shell></>;
}
