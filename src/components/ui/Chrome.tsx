import Link from "next/link";
import { ThemeToggle } from "@/components/client/widgets";
import { Logo } from "@/components/event/Sprite";
import { currentUser } from "@/lib/session";
import { unreadCount } from "@/modules/identity/queries";

export async function Header() {
  const user = await currentUser(), unread = user ? await unreadCount(user.id) : 0;
  return <><a className="skip" href="#icerik">İçeriğe geç</a><header className="topbar"><div className="wrap">
    <Link href="/" className="brand display" aria-label="Kırk Sekiz ana sayfa"><Logo />kırk sekiz</Link>
    <nav aria-label="Ana menü"><Link href="/oyunlar" className="hide-s">Oyunlar</Link><Link href="/arsiv">Arşiv</Link>
      {user ? <><Link href="/panel/bildirimler" aria-label={`Bildirimler${unread ? `, ${unread} okunmamış` : ""}`}><svg width="18" height="20" viewBox="0 0 18 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden><path d="M9 2a5.5 5.5 0 0 0-5.5 5.5c0 5-2 6.5-2 6.5h15s-2-1.500-2-6.500A5.500 5.500 0 0 0 9 2ZM7 17a2 2 0 0 0 4 0" /></svg>{unread > 0 && <span className="dot">{unread > 99 ? "99+" : unread}</span>}</Link><Link href="/panel">Panelim</Link></> : <Link href="/giris">Giriş</Link>}
      <ThemeToggle /></nav></div></header></>;
}
export const Footer = () => <footer className="footer"><div className="wrap row between"><p>Balıkesir Üniversitesi Bilgisayar Mühendisliği</p><nav className="row" aria-label="Alt menü"><Link href="/oyunlar">Oyunlar</Link><Link href="/belge/sorgula">Belge doğrula</Link><Link href="/kvkk">Kişisel veriler</Link></nav></div></footer>;
