import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { gather, t, type Tx } from "@/db/client";
import { command } from "@/lib/command";
import { badInput, conflict, notFound } from "@/lib/errors";
import { amount, dateTime, day, int, optDateTime, optFile, optText, optUrl, optUuid, reason, text, uuid } from "@/lib/input";
import { saveUpload } from "@/lib/storage";
import { byEarning, byEvent, byRow, byTraining, getEvent, notify } from "../shared";
import { earningAmount, pickRate, type Rate } from "./rules";

const finance = { can: "finance.manage", event: byEvent } as const;

/** Yalnızca "ödeme bekliyor" hakedişler yeniden hesaplanır; onaylı/ödenmiş satırlardaki tarife kopyası değişmez. */
async function recalculatePending(tx: Tx, eventId: string) {
  const rates = await tx.select().from(t.feeRates).where(eq(t.feeRates.eventId, eventId)) as Rate[];
  const pending = await tx.select().from(t.earnings).where(and(eq(t.earnings.eventId, eventId), eq(t.earnings.status, "pending"))).for("update");
  for (const e of pending) {
    const hourly = pickRate(rates, e)?.hourly ?? 0;
    if (hourly !== e.hourly) await tx.update(t.earnings).set({ hourly, amount: earningAmount(hourly, e.minutes) }).where(eq(t.earnings.id, e.id));
  }
  return pending.length;
}

export const saveRate = command({
  name: "fees.saveRate", summary: "Rol, kişi ve/veya eğitim bazlı saatlik ücret tanımlar", access: finance,
  input: z.object({ eventId: uuid, role: z.enum(["instructor", "assistant"]), userId: optUuid, trainingId: optUuid, hourly: amount }),
  async run(ctx, input) {
    if (input.trainingId && (await byTraining(ctx.tx, { trainingId: input.trainingId })) !== input.eventId) throw badInput("Eğitim bu etkinliğe ait değil.");
    const same = and(eq(t.feeRates.eventId, input.eventId), eq(t.feeRates.role, input.role),
      input.userId ? eq(t.feeRates.userId, input.userId) : isNull(t.feeRates.userId), input.trainingId ? eq(t.feeRates.trainingId, input.trainingId) : isNull(t.feeRates.trainingId));
    const [old] = await ctx.tx.select().from(t.feeRates).where(same).for("update");
    if (old) await ctx.tx.update(t.feeRates).set({ hourly: input.hourly, updatedAt: ctx.now }).where(eq(t.feeRates.id, old.id));
    else await ctx.tx.insert(t.feeRates).values(input);
    const n = await recalculatePending(ctx.tx, input.eventId);
    ctx.audit({ oldHourly: old?.hourly ?? null, newHourly: input.hourly });
    return { message: n ? "Tarife kaydedildi; bekleyen hakedişler güncellendi, onaylılar korundu." : "Tarife kaydedildi." };
  },
});
export const deleteRate = command({
  name: "fees.deleteRate", summary: "Ücret tarifesini siler", access: { can: "finance.manage", event: byRow(t.feeRates) }, input: z.object({ id: uuid }),
  async run(ctx, input, { eventId }) { await ctx.tx.delete(t.feeRates).where(eq(t.feeRates.id, input.id)); await recalculatePending(ctx.tx, eventId); return { message: "Tarife silindi." }; },
});

export const approveActual = command({
  name: "trainings.approveActual", summary: "Gerçekleşen süreyi onaylar ve hakedişleri otomatik oluşturur", access: { can: "finance.manage", event: byTraining },
  input: z.object({ trainingId: uuid, minutes: int(0, 1440) }),
  async run(ctx, input, { eventId }) {
    const [tr] = await ctx.tx.select().from(t.trainings).where(eq(t.trainings.id, input.trainingId)).for("update");
    if (tr!.actualApprovedAt) throw conflict("Süre zaten onaylı. Değişiklik için hakediş düzeltmesi yapın.");
    if (tr!.startsAt > ctx.now) throw conflict("Eğitim henüz başlamadı.");
    await ctx.tx.update(t.trainings).set({ actualMinutes: input.minutes, actualApprovedAt: ctx.now }).where(eq(t.trainings.id, tr!.id));
    const [staff, rates] = await gather(ctx.tx, [
      ctx.tx.select().from(t.trainingStaff).where(eq(t.trainingStaff.trainingId, tr!.id)),
      ctx.tx.select().from(t.feeRates).where(eq(t.feeRates.eventId, eventId)),
    ]);
    const missing: string[] = [];
    for (const s of staff) {
      const rate = pickRate(rates as Rate[], s);
      if (!rate) missing.push(s.userId);
      const hourly = rate?.hourly ?? 0;
      await ctx.tx.insert(t.earnings).values({ eventId, trainingId: tr!.id, userId: s.userId, role: s.role, minutes: input.minutes, hourly, amount: earningAmount(hourly, input.minutes) });
    }
    ctx.audit({ minutes: input.minutes, reported: tr!.actualMinutes, staff: staff.length });
    return { message: missing.length ? `Süre onaylandı; ${missing.length} kişinin tarifesi tanımlı değil, tutarı 0 ₺ görünüyor.` : "Süre onaylandı, hakedişler oluşturuldu." };
  },
});

export const approveEarning = command({
  name: "earnings.approve", summary: "Hakedişi onaylar; tutar ve tarife bu andan sonra sabittir", access: { can: "finance.manage", event: byEarning }, input: z.object({ earningId: uuid }),
  async run(ctx, input, { eventId }) {
    const [e] = await ctx.tx.update(t.earnings).set({ status: "approved", approvedBy: ctx.user.id, approvedAt: ctx.now }).where(and(eq(t.earnings.id, input.earningId), eq(t.earnings.status, "pending"))).returning();
    if (!e) throw conflict("Hakediş zaten onaylı.");
    await notify(ctx.tx, [e.userId], { eventId, title: "Hakedişiniz onaylandı", link: "/panel/hakedis" });
    return { message: "Hakediş onaylandı." };
  },
});
export const payEarning = command({
  name: "earnings.pay", summary: "Ödemeyi tarih ve açıklamayla işaretler", access: { can: "finance.manage", event: byEarning }, input: z.object({ earningId: uuid, paidOn: day, paymentNote: optText(300) }),
  async run(ctx, { earningId, ...input }, { eventId }) {
    const [e] = await ctx.tx.update(t.earnings).set({ status: "paid", ...input }).where(and(eq(t.earnings.id, earningId), eq(t.earnings.status, "approved"))).returning();
    if (!e) throw conflict("Yalnızca onaylı hakediş ödendi olarak işaretlenebilir.");
    await notify(ctx.tx, [e.userId], { eventId, title: "Hakedişiniz ödendi", link: "/panel/hakedis" });
    return { message: "Ödeme kaydedildi." };
  },
});
export const adjustEarning = command({
  name: "earnings.adjust", summary: "Onaylı süreyi gerekçeyle düzeltir; eski ve yeni değer kayda geçer", access: { can: "finance.manage", event: byEarning }, input: z.object({ earningId: uuid, minutes: int(0, 1440), reason }),
  async run(ctx, input) {
    const [e] = await ctx.tx.select().from(t.earnings).where(eq(t.earnings.id, input.earningId)).for("update");
    if (e!.status === "paid") throw conflict("Ödenmiş hakediş düzeltilemez; farkı bütçeye ayrı kalem olarak girin.");
    if (e!.minutes === input.minutes) throw badInput("Yeni süre eskisiyle aynı.");
    const newAmount = earningAmount(e!.hourly, input.minutes);
    await ctx.tx.insert(t.earningAdjustments).values({ earningId: e!.id, oldMinutes: e!.minutes, newMinutes: input.minutes, oldAmount: e!.amount, newAmount, reason: input.reason, byId: ctx.user.id });
    await ctx.tx.update(t.earnings).set({ minutes: input.minutes, amount: newAmount }).where(eq(t.earnings.id, e!.id));
    ctx.audit({ oldMinutes: e!.minutes, newMinutes: input.minutes, reason: input.reason });
    return { message: "Düzeltme kaydedildi." };
  },
});

/* ── Sponsor, bütçe, kaynak ── */
export const saveSponsor = command({
  name: "sponsors.save", summary: "Sponsor ekler (nakdi/ayni destek)", access: finance,
  input: z.object({ eventId: uuid, name: text(120), url: optUrl, tier: text(60), cashAmount: amount, inKind: optText(300), inKindValue: amount, logo: optFile }),
  async run(ctx, { logo, ...input }) {
    const logoFileId = logo ? (await saveUpload(ctx, logo, { rule: "image", scope: "public", kind: "sponsor", eventId: input.eventId, width: 600, field: "logo" })).id : null;
    await ctx.tx.insert(t.sponsors).values({ ...input, logoFileId });
    return { message: "Sponsor eklendi." };
  },
});
export const deleteSponsor = command({ name: "sponsors.delete", summary: "Sponsoru siler", access: { can: "finance.manage", event: byRow(t.sponsors) }, input: z.object({ id: uuid }), async run(ctx, i) { await ctx.tx.delete(t.sponsors).where(eq(t.sponsors.id, i.id)); return {}; } });

export const saveBudget = command({
  name: "budget.save", summary: "Gelir/gider kalemi ekler", access: finance,
  input: z.object({ eventId: uuid, direction: z.enum(["income", "expense"]), category: text(60), description: optText(300), planned: amount, actual: amount, entryDate: z.preprocess((v) => v || null, day.nullable()) }),
  async run(ctx, input) { await ctx.tx.insert(t.budgetEntries).values(input); return { message: "Kalem eklendi." }; },
});
export const deleteBudget = command({ name: "budget.delete", summary: "Bütçe kalemini siler", access: { can: "finance.manage", event: byRow(t.budgetEntries) }, input: z.object({ id: uuid }), async run(ctx, i) { await ctx.tx.delete(t.budgetEntries).where(eq(t.budgetEntries.id, i.id)); return {}; } });

export const saveEquipment = command({
  name: "equipment.save", summary: "Envantere ekipman ekler", access: finance, input: z.object({ eventId: uuid, name: text(120), quantity: int(1, 10000), note: optText(300) }),
  async run(ctx, input) { await ctx.tx.insert(t.equipment).values(input); return { message: "Ekipman eklendi." }; },
});
export const deleteEquipment = command({ name: "equipment.delete", summary: "Ekipmanı siler", access: { can: "finance.manage", event: byRow(t.equipment) }, input: z.object({ id: uuid }), async run(ctx, i) { await ctx.tx.delete(t.equipment).where(eq(t.equipment.id, i.id)); return {}; } });
export const allocate = command({
  name: "equipment.allocate", summary: "Ekipmanı takıma tahsis eder; stok aşılamaz", access: { can: "finance.manage", event: byRow(t.equipment) }, input: z.object({ id: uuid, teamId: uuid, quantity: int(0, 10000) }),
  async run(ctx, input, { eventId }) {
    const [item] = await ctx.tx.select().from(t.equipment).where(eq(t.equipment.id, input.id)).for("update");
    const [team] = await ctx.tx.select().from(t.teams).where(and(eq(t.teams.id, input.teamId), eq(t.teams.eventId, eventId)));
    if (!team) throw notFound("Takım");
    const key = and(eq(t.equipmentAllocations.equipmentId, input.id), eq(t.equipmentAllocations.teamId, input.teamId));
    if (!input.quantity) { await ctx.tx.delete(t.equipmentAllocations).where(key); return { message: "Tahsis kaldırıldı." }; }
    const [used] = await ctx.tx.select({ n: sql<number>`coalesce(sum(${t.equipmentAllocations.quantity}), 0)::int` }).from(t.equipmentAllocations).where(and(eq(t.equipmentAllocations.equipmentId, input.id), ne(t.equipmentAllocations.teamId, input.teamId)));
    if (used!.n + input.quantity > item!.quantity) throw conflict(`Stokta yalnızca ${item!.quantity - used!.n} adet var.`);
    await ctx.tx.insert(t.equipmentAllocations).values({ equipmentId: input.id, teamId: input.teamId, quantity: input.quantity })
      .onConflictDoUpdate({ target: [t.equipmentAllocations.equipmentId, t.equipmentAllocations.teamId], set: { quantity: input.quantity } });
    return { message: "Tahsis edildi." };
  },
});

export const saveWorkspace = command({ name: "workspaces.save", summary: "Çalışma alanı ekler", access: finance, input: z.object({ eventId: uuid, name: text(80), capacity: int(1, 500) }), async run(ctx, input) { await ctx.tx.insert(t.workspaces).values(input); return { message: "Alan eklendi." }; } });
export const deleteWorkspace = command({ name: "workspaces.delete", summary: "Çalışma alanını siler", access: { can: "finance.manage", event: byRow(t.workspaces) }, input: z.object({ id: uuid }), async run(ctx, i) { await ctx.tx.delete(t.workspaces).where(eq(t.workspaces.id, i.id)); return {}; } });
export const assignWorkspace = command({
  name: "workspaces.assign", summary: "Takıma çalışma alanı verir", access: finance, input: z.object({ eventId: uuid, teamId: uuid, workspaceId: optUuid }),
  async run(ctx, input) {
    if (input.workspaceId) {
      const [w] = await ctx.tx.select().from(t.workspaces).where(and(eq(t.workspaces.id, input.workspaceId), eq(t.workspaces.eventId, input.eventId)));
      if (!w) throw notFound("Çalışma alanı");
    }
    const [row] = await ctx.tx.update(t.teams).set({ workspaceId: input.workspaceId }).where(and(eq(t.teams.id, input.teamId), eq(t.teams.eventId, input.eventId))).returning();
    if (!row) throw notFound("Takım");
    return { message: "Alan atandı." };
  },
});

export const saveMeal = command({ name: "meals.save", summary: "Yemek/ikram planlar", access: finance, input: z.object({ eventId: uuid, servedAt: dateTime, name: text(120), headcount: int(1, 5000), unitCost: amount }), async run(ctx, input) { await ctx.tx.insert(t.meals).values(input); return { message: "İkram eklendi." }; } });
export const deleteMeal = command({ name: "meals.delete", summary: "İkram planını siler", access: { can: "finance.manage", event: byRow(t.meals) }, input: z.object({ id: uuid }), async run(ctx, i) { await ctx.tx.delete(t.meals).where(eq(t.meals.id, i.id)); return {}; } });

export const saveOrgTask = command({
  name: "orgTasks.save", summary: "Organizatörler arasında görev dağıtır", access: { can: "event.manage", event: byEvent }, input: z.object({ eventId: uuid, title: text(200), assigneeId: optUuid, dueAt: optDateTime }),
  async run(ctx, input) {
    await ctx.tx.insert(t.orgTasks).values(input);
    const event = await getEvent(ctx.tx, input.eventId);
    if (input.assigneeId) await notify(ctx.tx, [input.assigneeId], { eventId: event.id, title: `Yeni görev: ${input.title}`, link: `/yonetim/${event.slug}/organizasyon` });
    return { message: "Görev eklendi." };
  },
});
export const setOrgTask = command({ name: "orgTasks.setStatus", summary: "Organizasyon görevinin durumunu değiştirir", access: { can: "event.manage", event: byRow(t.orgTasks) }, input: z.object({ id: uuid, status: z.enum(["todo", "doing", "done"]) }), async run(ctx, i) { await ctx.tx.update(t.orgTasks).set({ status: i.status }).where(eq(t.orgTasks.id, i.id)); return {}; } });
export const deleteOrgTask = command({ name: "orgTasks.delete", summary: "Organizasyon görevini siler", access: { can: "event.manage", event: byRow(t.orgTasks) }, input: z.object({ id: uuid }), async run(ctx, i) { await ctx.tx.delete(t.orgTasks).where(eq(t.orgTasks.id, i.id)); return {}; } });
