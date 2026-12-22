import { sign, safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";

/** Oyun adresi süreli imza taşır; oturum çerezi gerekmez, çünkü oyun kökeni oturumdan yalıtılmıştır. */
export function playUrl(versionId: string, hours = 6) {
  const exp = Math.floor(Date.now() / 1000) + hours * 3600;
  return `${env.GAMES_ORIGIN ?? ""}/play/${versionId}.${exp}.${sign("play", `${versionId}|${exp}`)}/index.html`;
}
export function verifyPlay(ticket: string) {
  const [versionId, exp, mac] = ticket.split(".");
  if (!versionId || !exp || !mac || !safeEqual(mac, sign("play", `${versionId}|${exp}`)) || Number(exp) * 1000 < Date.now()) return null;
  return versionId;
}
