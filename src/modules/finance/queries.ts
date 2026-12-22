import { and, asc, desc, eq, sql } from "drizzle-orm";
import { t, type Exec, ref } from "@/db/client";

/** `userId` verilirse yalnızca o kişinin satırları döner; eğitmen sayfaları bunu daima kendi kimliğiyle çağırır. */
export async function listEarnings(tx: Exec, by: { eventId?: string; userId?: string }) {
  return tx.select({
    id: t.earnings.id, userId: t.earnings.userId, name: t.users.name, role: t.earnings.role, training: t.trainings.title, startsAt: t.trainings.startsAt, plannedMinutes: t.trainings.plannedMinutes,
    minutes: t.earnings.minutes, hourly: t.earnings.hourly, amount: t.earnings.amount, status: t.earnings.status, paidOn: t.earnings.paidOn, paymentNote: t.earnings.paymentNote, event: t.events.name,
    adjustments: sql<{ oldMinutes: number; newMinutes: number; oldAmount: number; newAmount: number; reason: string; at: string }[]>`coalesce((select json_agg(json_build_object('oldMinutes', a.old_minutes, 'newMinutes', a.new_minutes, 'oldAmount', a.old_amount, 'newAmount', a.new_amount, 'reason', a.reason, 'at', a.at) order by a.at) from earning_adjustments a where a.earning_id = ${ref(t.earnings.id)}), '[]'::json)`,
  }).from(t.earnings).innerJoin(t.users, eq(t.users.id, t.earnings.userId)).innerJoin(t.trainings, eq(t.trainings.id, t.earnings.trainingId)).innerJoin(t.events, eq(t.events.id, t.earnings.eventId))
    .where(and(by.eventId ? eq(t.earnings.eventId, by.eventId) : undefined, by.userId ? eq(t.earnings.userId, by.userId) : undefined)).orderBy(desc(t.trainings.startsAt), asc(t.users.name));
}

export async function budgetSummary(tx: Exec, eventId: string) {
  const [entries, sponsors, [staff], [meals]] = await Promise.all([
    tx.select().from(t.budgetEntries).where(eq(t.budgetEntries.eventId, eventId)).orderBy(asc(t.budgetEntries.direction), asc(t.budgetEntries.category)),
    tx.select().from(t.sponsors).where(eq(t.sponsors.eventId, eventId)).orderBy(desc(t.sponsors.cashAmount)),
    tx.select({ total: sql<number>`coalesce(sum(${t.earnings.amount}), 0)::float8`, paid: sql<number>`coalesce(sum(${t.earnings.amount}) filter (where ${t.earnings.status} = 'paid'), 0)::float8`, minutes: sql<number>`coalesce(sum(${t.earnings.minutes}), 0)::int` }).from(t.earnings).where(eq(t.earnings.eventId, eventId)),
    tx.select({ total: sql<number>`coalesce(sum(${t.meals.headcount} * ${t.meals.unitCost}), 0)::float8` }).from(t.meals).where(eq(t.meals.eventId, eventId)),
  ]);
  const sum = (dir: string, key: "planned" | "actual") => entries.filter((e) => e.direction === dir).reduce((s, e) => s + e[key], 0);
  const sponsorCash = sponsors.reduce((s, x) => s + x.cashAmount, 0), inKind = sponsors.reduce((s, x) => s + x.inKindValue, 0);
  const income = sponsorCash + sum("income", "actual"), expense = sum("expense", "actual") + staff!.total + meals!.total;
  const byCategory = Object.entries(entries.filter((e) => e.direction === "expense").reduce<Record<string, number>>((m, e) => ({ ...m, [e.category]: (m[e.category] ?? 0) + e.actual }), { "Eğitmen ücretleri": staff!.total, "Yemek ve ikram": meals!.total }))
    .filter(([, v]) => v > 0).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  return { entries, sponsors, sponsorCash, inKind, staff: staff!, mealCost: meals!.total, income, expense, balance: income - expense, plannedIncome: sum("income", "planned") + sponsorCash, plannedExpense: sum("expense", "planned") + staff!.total + meals!.total, byCategory };
}
