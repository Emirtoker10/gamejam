export type Rate = { role: "instructor" | "assistant"; userId: string | null; trainingId: string | null; hourly: number };

/** Tarife önceliği: kişi+eğitim → eğitim → kişi → rolün genel tarifesi. */
export function pickRate(rates: Rate[], who: { role: Rate["role"]; userId: string; trainingId: string }) {
  const fit = rates.filter((r) => r.role === who.role && (r.userId === null || r.userId === who.userId) && (r.trainingId === null || r.trainingId === who.trainingId));
  const rank = (r: Rate) => (r.trainingId ? 2 : 0) + (r.userId ? 1 : 0);
  return fit.sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

/** Kuruş hatasını önlemek için hesap tamsayı kuruşla yapılır. */
export const earningAmount = (hourly: number, minutes: number) => Math.round((Math.round(hourly * 100) * minutes) / 60) / 100;
