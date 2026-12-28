"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { send } from "./form";

export function ThemeToggle({ nonce: _n }: { nonce?: string }) {
  return <button type="button" className="iconbtn" aria-label="Açık/koyu temayı değiştir" onClick={() => {
    const root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark"; document.cookie = `tema=${root.dataset.theme};path=/;max-age=31536000;samesite=lax`;
  }}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M9 1h0v16a8 8 0 0 0 0-16Z" fill="currentColor" /><circle cx="9" cy="9" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg></button>;
}

export type NavItem = { href: string; label: string } | { group: string };
export function SideNav({ items, label, children }: { items: NavItem[]; label: string; children?: ReactNode }) {
  const path = usePathname(), ref = useRef<HTMLUListElement>(null);
  const current = items.filter((i): i is { href: string; label: string } => "href" in i && (path === i.href || path.startsWith(`${i.href}/`))).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  useEffect(() => { const el = ref.current?.querySelector<HTMLElement>('[aria-current="page"]'); if (el && ref.current) ref.current.scrollLeft = el.offsetLeft - 16; }, [current]);
  return <nav className="side" aria-label={label}><ul ref={ref}>{items.map((i) => "group" in i ? <li key={i.group} className="group">{i.group}</li> : <li key={i.href}><Link href={i.href} prefetch={false} aria-current={current === i.href ? "page" : undefined}>{i.label}</Link></li>)}</ul>{children}</nav>;
}

export function Countdown({ to, serverNow }: { to: string; serverNow: number }) {
  // Sunucu saati esas alınır: bilgisayarının saati yanlış olan katılımcı doğru süreyi görür.
  const [now, set] = useState(serverNow), router = useRouter();
  useEffect(() => {
    const skew = serverNow - Date.now(), id = setInterval(() => { const n = Date.now() + skew; set(n); if (n >= +new Date(to)) { clearInterval(id); router.refresh(); } }, 1000);
    return () => clearInterval(id);
  }, [to, serverNow, router]);
  const s = Math.max(0, Math.floor((+new Date(to) - now) / 1000));
  const parts: [number, string][] = [[Math.floor(s / 86400), "gün"], [Math.floor(s / 3600) % 24, "saat"], [Math.floor(s / 60) % 60, "dakika"], [s % 60, "saniye"]];
  return <div className="countdown" role="timer">{parts.map(([n, l]) => <div key={l}><b className="display num">{String(n).padStart(2, "0")}</b><span>{l}</span></div>)}</div>;
}

/** Yoklama ve giriş bağlantıları: anahtar adresin # kısmından okunur, adres çubuğundan hemen silinir. */
export function useHashToken() {
  const [token, set] = useState<string | null>(null);
  useEffect(() => { const h = location.hash.slice(1); set(h); if (h) history.replaceState(null, "", location.pathname + location.search); }, []);
  return token;
}

export function CheckIn() {
  const token = useHashToken(), [state, set] = useState<{ ok?: boolean; text: string }>({ text: "Kod okunuyor…" }), sent = useRef(false);
  const [scan, setScan] = useState(false), video = useRef<HTMLVideoElement>(null);
  async function submit(value: string) {
    set({ text: "Yoklama gönderiliyor…" });
    const body = new FormData(); body.append("token", value);
    const { status, data } = await send("attendance.checkIn", body);
    if (status === 401) { set({ ok: false, text: "Önce giriş yapın, ardından ekrandaki kodu yeniden okutun." }); return; }
    set({ ok: status === 200, text: data.message ?? data.error ?? "" });
  }
  useEffect(() => { if (token === null || sent.current) return; sent.current = true; if (token) void submit(token); else set({ text: "Eğitim salonundaki QR kodunu telefonunuzun kamerasıyla okutun." }); }, [token]);
  useEffect(() => {
    if (!scan) return;
    let stream: MediaStream | undefined, stop = false;
    type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
    const Api = (window as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
    if (!Api) { setScan(false); set({ ok: false, text: "Bu tarayıcı kod okuyamıyor. Telefonun kamera uygulamasını kullanın." }); return; }
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        video.current!.srcObject = stream; await video.current!.play();
        const detector = new Api({ formats: ["qr_code"] });
        while (!stop) {
          const value = (await detector.detect(video.current!).catch(() => []))[0]?.rawValue.split("#")[1];
          if (value) { setScan(false); void submit(value); return; }
          await new Promise((r) => setTimeout(r, 300));
        }
      } catch { setScan(false); set({ ok: false, text: "Kamera açılamadı. İzin verin ya da telefonun kamera uygulamasını kullanın." }); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((x) => x.stop()); };
  }, [scan]);
  return <div className="stack"><p className={`note ${state.ok === undefined ? "" : state.ok ? "good" : "bad"}`} role="status">{state.text}</p>
    {scan ? <video ref={video} playsInline muted style={{ borderRadius: 8, width: "100%" }} /> : !state.ok && <button type="button" className="btn primary" onClick={() => setScan(true)}>Kamerayla okut</button>}
    {state.ok === false && <Link className="btn ghost" href="/giris?devam=/yoklama">Giriş yap</Link>}</div>;
}

export function QrPanel({ sessionId }: { sessionId: string }) {
  const [data, set] = useState<{ open: boolean; svg?: string; count: number; until?: string } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, alive = true;
    const load = async () => {
      const res = await fetch(`/api/qr/${sessionId}`).catch(() => null), d = res?.ok ? await res.json() : null;
      if (!alive) return;
      if (d) set(d);
      timer = setTimeout(load, Math.min(4000, (d?.refreshIn ?? 4000) + 150));
    };
    void load();
    return () => { alive = false; clearTimeout(timer); };
  }, [sessionId]);
  if (!data) return <p className="soft">Kod hazırlanıyor…</p>;
  return <div className="stack" style={{ textAlign: "center" }}>
    {/* SVG'yi kendi sunucumuzdaki qrcode kütüphanesi üretir; kullanıcı girdisi içermez. */}
    {data.open ? <div className="qr" role="img" aria-label="Yoklama QR kodu" dangerouslySetInnerHTML={{ __html: data.svg! }} /> : <p className="note">QR yoklama kapalı.</p>}
    <p className="display num" style={{ fontSize: "3rem" }} aria-live="polite">{data.count}</p><p className="soft">kişi yoklama verdi</p></div>;
}

export function GameFrame({ src, title }: { src: string; title: string }) {
  const [on, set] = useState(false), box = useRef<HTMLDivElement>(null);
  return <div className="stack tight"><div className="playerwrap" ref={box}>
    {/* allow-same-origin bilerek yok: oyun çerezlere, depolamaya ve üst sayfaya erişemez. */}
    {on ? <iframe className="player" src={src} title={title} sandbox="allow-scripts allow-pointer-lock" allow="fullscreen; gamepad; autoplay" referrerPolicy="no-referrer" /> : <><div className="player" /><div className="start"><button type="button" className="btn primary" onClick={() => set(true)}>Tarayıcıda oyna</button></div></>}</div>
    {on && <button type="button" className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => void box.current?.requestFullscreen()}>Tam ekran</button>}</div>;
}

type Tile = { id: string; kind: string; fileId: string; caption: string; author: string; likes: number; tags: string[] };
export function Wall({ eventId, initial }: { eventId: string; initial: Tile[] }) {
  const [tiles, set] = useState(initial);
  useEffect(() => { const id = setInterval(async () => { const r = await fetch(`/api/wall/${eventId}`).catch(() => null); if (r?.ok) set((await r.json()).posts); }, 8000); return () => clearInterval(id); }, [eventId]);
  if (!tiles.length) return <p style={{ padding: "2rem" }}>İlk fotoğraf paylaşıldığında burada görünecek.</p>;
  return <div className="tiles">{tiles.slice(0, 9).map((p) => <figure key={p.id}>{p.kind === "video" ? <video src={`/api/files/${p.fileId}`} autoPlay muted loop playsInline /> : <img src={`/api/files/${p.fileId}`} alt={p.caption || `${p.author} paylaştı`} />}<figcaption><strong>{p.author}</strong>{p.caption && ` ${p.caption}`}{p.likes > 0 && ` · ${p.likes} beğeni`}</figcaption></figure>)}</div>;
}
