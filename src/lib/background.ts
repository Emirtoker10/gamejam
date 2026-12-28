import "server-only";
import { after } from "next/server";
import { env } from "./env";

let last = 0;
/**
 * Sürekli çalışan işleyicisi olmayan barındırmada (Vercel) arka plan işlerini isteğin ardından yürütür; yanıt beklemez.
 * Sayfa gezintisi en çok 10 saniyede bir, kayıt değiştiren işlemler (`now`) hemen tetikler.
 */
export function nudge(now = false) {
  if (env.WORKER_ON_REQUEST !== "1" || (!now && Date.now() - last < 10_000)) return;
  last = Date.now();
  after(async () => { const { tick } = await import("@/modules/system/tasks"); await tick(true); });
}
