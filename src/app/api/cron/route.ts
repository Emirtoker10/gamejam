import { timingSafeEqual } from "node:crypto";
import { sha256 } from "@/lib/crypto";
import { env } from "@/lib/env";
import { tick } from "@/modules/system/tasks";

/** Zamanlayıcının çağırdığı adres: siteye kimse girmese de hatırlatmalar ve planlı işler yürür. CRON_SECRET yoksa kapalıdır. */
export async function GET(req: Request) {
  const given = sha256(req.headers.get("authorization") ?? ""), wanted = sha256(`Bearer ${env.CRON_SECRET}`);
  if (!env.CRON_SECRET || !timingSafeEqual(Buffer.from(given), Buffer.from(wanted))) return new Response("Bulunamadı", { status: 404 });
  await tick(true);
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
