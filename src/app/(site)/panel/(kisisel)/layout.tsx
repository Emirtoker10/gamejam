import { Shell } from "@/components/ui/Shell";
import type { NavItem } from "@/components/client/widgets";
import { requireUser } from "@/lib/session";

export default async function PersonalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const items: NavItem[] = [{ href: "/panel", label: "Etkinliklerim" }, { href: "/panel/bildirimler", label: "Bildirimler" }, { href: "/panel/belgeler", label: "Belgelerim" }, { href: "/panel/hakedis", label: "Hakedişlerim" }, { href: "/panel/profil", label: "Profil ve güvenlik" }];
  if (user.isAdmin) items.push({ group: "Sistem" }, { href: "/yonetim", label: "Sistem yönetimi" });
  return <Shell items={items} label="Kişisel menü">{children}</Shell>;
}
