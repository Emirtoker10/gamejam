import Link from "next/link";

export const Missing = () => <main id="icerik"><div className="wrap narrow stack"><h1 className="display" style={{ fontSize: "3.4rem" }}>Yanlış patika</h1><p>Aradığınız sayfa yok ya da görme yetkiniz bulunmuyor.</p><p><Link className="btn" href="/">Ana sayfaya dön</Link></p></div></main>;

/** Yalnızca panel ve yönetim sayfalarında: genel sayfalar akışa alınmaz ki bulunamayan adres gerçek 404 dönsün. */
export const Loading = () => <p className="soft" role="status" aria-busy="true">Yükleniyor…</p>;
