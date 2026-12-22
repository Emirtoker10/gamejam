import Link from "next/link";
import { Footer, Header } from "@/components/ui/Chrome";
export default function NotFound() { return <><Header /><main id="icerik"><div className="wrap narrow stack"><h1 className="display" style={{ fontSize: "4.5rem" }}>İlmek kaçmış</h1><p>Aradığınız sayfa yok ya da görme yetkiniz bulunmuyor.</p><p><Link className="btn" href="/">Ana sayfaya dön</Link></p></div></main><Footer /></>; }
