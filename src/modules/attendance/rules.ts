import { safeEqual, sign } from "@/lib/crypto";
import type { EventConfig } from "../events/config";

export type Status = "present" | "late" | "excused" | "absent";
type Cfg = EventConfig["attendance"];

/** `null` = kaydı olmayan (devamsız sayılan) geçmiş oturum. */
export function attendanceRate(cfg: Cfg, statuses: (Status | null)[]) {
  let total = 0, credit = 0;
  for (const s of statuses) {
    if (s === "excused" && cfg.excused === "exclude") continue;
    total++;
    if (s === "present" || (s === "excused" && cfg.excused === "present")) credit += 1;
    else if (s === "late") credit += cfg.lateCredit / 100;
  }
  return total ? (credit / total) * 100 : null;
}

export function standing(cfg: Cfg, rate: number | null): "unknown" | "ok" | "warning" | "failing" {
  if (rate === null) return "unknown";
  return rate < cfg.minRate ? "failing" : rate < cfg.warnRate ? "warning" : "ok";
}

/** QR içeriği sunucuda saklanmaz: oturum + zaman dilimi HMAC'i. Ekrandaki kod her dilimde değişir. */
export const qrToken = (sessionId: string, secret: string, seconds: number, now = Date.now()) => {
  const slot = Math.floor(now / 1000 / seconds);
  return `${sessionId}.${slot}.${sign("qr", `${sessionId}|${slot}|${secret}`, 22)}`;
};

export function verifyQr(token: string, secret: string, seconds: number, now = Date.now()): "ok" | "expired" | "invalid" {
  const [sessionId, slotText, mac] = token.split(".");
  const slot = Number(slotText);
  if (!sessionId || !mac || !Number.isInteger(slot)) return "invalid";
  if (!safeEqual(mac, sign("qr", `${sessionId}|${slot}|${secret}`, 22))) return "invalid";
  // Tarama gecikmesi için yalnızca bir önceki dilim kabul edilir.
  const age = Math.floor(now / 1000 / seconds) - slot;
  return age === 0 || age === 1 ? "ok" : "expired";
}
