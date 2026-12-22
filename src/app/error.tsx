"use client";
export default function ErrorPage({ reset, error }: { reset: () => void; error: Error & { digest?: string } }) {
  return <main id="icerik"><div className="wrap narrow stack"><h1>Sayfa yüklenemedi</h1><p>Beklenmeyen bir sorun oldu. Verileriniz etkilenmedi; tekrar deneyebilirsiniz.</p>{error.digest && <p className="soft small">Destek kodu: {error.digest}</p>}<p><button className="btn" onClick={reset}>Tekrar dene</button></p></div></main>;
}
