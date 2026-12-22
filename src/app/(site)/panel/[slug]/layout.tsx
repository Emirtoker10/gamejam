import Link from "next/link";
import type { NavItem } from "@/components/client/widgets";
import { Shell } from "@/components/ui/Shell";
import { eventPage } from "@/lib/guard";

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params, { event, can } = await eventPage(slug, "event.view"), b = `/panel/${slug}`;
  const items: NavItem[] = [{ href: b, label: "Genel bakış" }, { href: `${b}/egitimler`, label: "Eğitimler" }];
  if (can("participate")) items.push({ href: `${b}/yoklama`, label: "Devam durumum" }, { href: `${b}/girdiler`, label: "Yaratıcı girdilerim" }, { href: `${b}/takim`, label: "Takımım" }, { href: `${b}/oyun`, label: "Oyun teslimi" });
  if (can("support.handle")) items.push({ href: `${b}/destek`, label: "Destek talepleri" });
  if (can("jury.score")) items.push({ href: `${b}/juri`, label: "Jüri" });
  items.push({ href: `${b}/medya`, label: "Medya" }, { href: `${b}/duyurular`, label: "Duyurular" });
  if (can("event.manage")) items.push({ href: `/yonetim/${slug}`, label: "Etkinliği yönet" });
  return <><div className="wrap row between" style={{ paddingTop: "1rem" }}><p><Link href={`/etkinlik/${slug}`} className="strong">{event.name}</Link></p>{event.status === "archived" && <span className="badge">Arşivlendi, salt okunur</span>}</div><Shell items={items} label={`${event.name} menüsü`}>{children}</Shell></>;
}
