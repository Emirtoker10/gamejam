import { NextResponse, type NextRequest } from "next/server";

/** Her sayfa isteğine tek kullanımlık CSP nonce'ı. Satır içi betik enjeksiyonu (XSS) çalışamaz. */
const https = !!process.env.VERCEL || !!process.env.APP_URL?.startsWith("https://");

export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === "development";
  const games = process.env.GAMES_ORIGIN || "";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "media-src 'self' blob:",
    "font-src 'self'", `connect-src 'self'${dev ? " ws:" : ""}`, `frame-src 'self' ${games} https://www.youtube-nocookie.com https://player.vimeo.com`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", csp);
  headers.set("x-path", req.nextUrl.pathname + req.nextUrl.search);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", csp);
  if (https) res.headers.set("strict-transport-security", "max-age=63072000; includeSubDomains"); // derleme anındaki ayara bağlı kalmasın
  return res;
}
// API gövdeleri bu katmandan geçmez; büyük yüklemeler iki kez tamponlanmaz.
export const config = { matcher: ["/((?!api/|play/|_next/|favicon|icon).*)"] };
