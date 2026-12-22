import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, t } from "@/db/client";
import { env } from "@/lib/env";
import { storagePath } from "@/lib/storage";
import { extOf, WEB_TYPES } from "@/modules/jam/archive-file";
import { verifyPlay } from "@/modules/jam/play";

/**
 * HTML5 oyun izolasyonu: `sandbox` yönergesi (allow-same-origin YOK) belgeyi opak kökene koyar. Oyun, adres çubuğundan
 * doğrudan açılsa bile çerezleri, localStorage'ı ve API yanıtlarını okuyamaz; connect-src yalnızca kendi dosyalarına izin verir.
 */
export async function GET(req: Request, ctx: { params: Promise<{ ticket: string; path: string[] }> }) {
  const { ticket, path: parts } = await ctx.params;
  const gone = new Response("Bulunamadı", { status: 404 });
  const versionId = verifyPlay(ticket);
  if (!versionId) return gone;
  const [v] = await db.select({ key: t.gameVersions.playKey }).from(t.gameVersions).where(eq(t.gameVersions.id, versionId));
  const type = WEB_TYPES[extOf(parts.at(-1) ?? "")];
  if (!v?.key || !type) return gone;
  const root = path.resolve(storagePath(v.key)), target = path.resolve(root, ...parts.map(decodeURIComponent));
  if (!target.startsWith(root + path.sep)) return gone;
  const body = await readFile(target).catch(() => null);
  if (!body) return gone;
  const self = `${env.GAMES_ORIGIN ?? new URL(req.url).protocol + "//" + req.headers.get("host")}/play/${ticket}/`;
  return new Response(new Uint8Array(body), { headers: {
    "content-type": type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600", "referrer-policy": "no-referrer",
    "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin",
    "content-security-policy": [
      "sandbox allow-scripts allow-pointer-lock", `default-src ${self} data: blob:`, `script-src ${self} 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:`, `style-src ${self} 'unsafe-inline'`,
      `connect-src ${self} data: blob:`, `worker-src ${self} blob:`, "form-action 'none'", "base-uri 'none'", `frame-ancestors ${new URL(env.APP_URL).origin}${env.APP_ENV === "production" ? "" : " http://localhost:*"}`,
    ].join("; "),
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), autoplay=(self), fullscreen=(self), gamepad=(self)",
  } });
}
