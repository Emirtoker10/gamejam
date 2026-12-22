import { Shell } from "@/components/ui/Shell";
import { adminPage } from "@/lib/guard";
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await adminPage();
  return <Shell label="Sistem menüsü" items={[{ href: "/yonetim", label: "Etkinlikler" }, { href: "/yonetim/kullanicilar", label: "Kullanıcılar" }, { href: "/yonetim/listeler", label: "Fakülte ve bölümler" }, { href: "/yonetim/karsilastirma", label: "Yıl karşılaştırması" }, { href: "/panel", label: "Panelim" }]}>{children}</Shell>;
}
