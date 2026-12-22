import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { t, type Exec } from "@/db/client";
import { can, command, rolesOf, type UserCtx } from "@/lib/command";
import { randomToken } from "@/lib/crypto";
import { badInput, conflict } from "@/lib/errors";
import { fmtDateTime } from "@/lib/format";
import { dateTime, int, optFile, optText, optUrl, optUuid, text, uuid } from "@/lib/input";
import { saveUpload } from "@/lib/storage";
import { byEvent, byMaterial, byQuestion, byTraining, getEvent, jsonOf, membersOf, notify } from "../shared";

export const isStaff = async (tx: Exec, trainingId: string, userId: string) =>
  (await tx.select().from(t.trainingStaff).where(and(eq(t.trainingStaff.trainingId, trainingId), eq(t.trainingStaff.userId, userId)))).length > 0;

/** Eğitimin kendi eğitmeni ya da etkinlik organizatörü. Eski eğitmenin görevi kaldırıldıysa erişimi de biter. */
export async function canTeach(ctx: Pick<UserCtx, "tx" | "user">, eventId: string, trainingId: string) {
  if (await can(ctx.tx, ctx.user, eventId, "trainings.manage")) return true;
  const roles = await rolesOf(ctx.tx, ctx.user.id, eventId);
  return roles.some((r) => r === "instructor" || r === "assistant") && isStaff(ctx.tx, trainingId, ctx.user.id);
}

export const saveTraining = command({
  name: "trainings.save", summary: "Eğitim planlar ya da günceller; değişikliği ilgililere bildirir", access: { can: "trainings.manage", event: byEvent },
  input: z.object({
    eventId: uuid, trainingId: optUuid, title: text(150, 3), description: optText(4000), location: optText(200), startsAt: dateTime, plannedMinutes: int(15, 1440),
    instructors: jsonOf(z.array(uuid).max(20)).default([]), assistants: jsonOf(z.array(uuid).max(20)).default([]),
  }),
  async run(ctx, { trainingId, instructors, assistants, ...values }) {
    const { tx } = ctx;
    const event = await getEvent(tx, values.eventId);
    if (instructors.some((id) => assistants.includes(id))) throw badInput("Bir kişi aynı eğitimde hem eğitmen hem yardımcı olamaz.");
    for (const [role, ids] of [["instructor", instructors], ["assistant", assistants]] as const) {
      const allowed = new Set((await membersOf(tx, event.id, [role])).map((m) => m.id));
      if (ids.some((id) => !allowed.has(id))) throw badInput("Seçilen kişi bu etkinlikte ilgili role sahip değil.");
    }
    let id = trainingId;
    if (id) {
      const [before] = await tx.select().from(t.trainings).where(and(eq(t.trainings.id, id), eq(t.trainings.eventId, event.id))).for("update");
      if (!before) throw badInput("Eğitim bu etkinliğe ait değil.");
      const staffBefore = await tx.select().from(t.trainingStaff).where(eq(t.trainingStaff.trainingId, id));
      if (before.actualApprovedAt && staffBefore.some((s) => !(s.role === "instructor" ? instructors : assistants).includes(s.userId))) throw conflict("Süresi onaylanmış eğitimin eğitmenleri değiştirilemez.");
      await tx.update(t.trainings).set(values).where(eq(t.trainings.id, id));
      if (+before.startsAt !== +values.startsAt || before.location !== values.location) {
        const people = await membersOf(tx, event.id, ["participant", "instructor", "assistant"]);
        await notify(tx, people.map((p) => p.id), { eventId: event.id, title: `Program değişti: ${values.title}`, body: `${fmtDateTime(values.startsAt)}, ${values.location || "konum belirtilmedi"}`, link: `/panel/${event.slug}/egitimler/${id}` });
      }
      await tx.delete(t.trainingStaff).where(eq(t.trainingStaff.trainingId, id));
    } else {
      const [row] = await tx.insert(t.trainings).values(values).returning();
      id = row!.id;
      await tx.insert(t.attendanceSessions).values({ trainingId: id, label: "Yoklama", startsAt: values.startsAt, qrSecret: randomToken() });
    }
    const staff = [...instructors.map((userId) => ({ trainingId: id!, userId, role: "instructor" as const })), ...assistants.map((userId) => ({ trainingId: id!, userId, role: "assistant" as const }))];
    if (staff.length) await tx.insert(t.trainingStaff).values(staff);
    return { message: "Eğitim kaydedildi.", trainingId: id };
  },
});

export const deleteTraining = command({
  name: "trainings.delete", summary: "Hakedişi oluşmamış eğitimi siler", access: { can: "trainings.manage", event: byTraining }, input: z.object({ trainingId: uuid }),
  async run(ctx, input) {
    const [e] = await ctx.tx.select().from(t.earnings).where(eq(t.earnings.trainingId, input.trainingId)).limit(1);
    if (e) throw conflict("Hakedişi olan eğitim silinemez.");
    await ctx.tx.delete(t.trainings).where(eq(t.trainings.id, input.trainingId));
    return { message: "Eğitim silindi." };
  },
});

const staffRule = { rule: "eğitimin eğitmeni/yardımcısı ya da organizatör" } as const;

export const addMaterial = command({
  name: "materials.add", summary: "Not, sunum, PDF, kaynak kod, video ya da bağlantı paylaşır", maxBodyMb: 52,
  access: { ...staffRule, event: byTraining, check: async (ctx, i) => canTeach(ctx, await byTraining(ctx.tx, i), i.trainingId) },
  input: z.object({ trainingId: uuid, kind: z.enum(["note", "slides", "pdf", "code", "video", "link"]), title: text(150), body: optText(10000), url: optUrl, file: optFile }),
  async run(ctx, { file, ...input }, { eventId }) {
    if (!file && !input.url && !input.body) throw badInput("Metin, bağlantı ya da dosya ekleyin.");
    const fileId = file ? (await saveUpload(ctx, file, { rule: "material", scope: "event", kind: "material", eventId, field: "file" })).id : null;
    await ctx.tx.insert(t.materials).values({ ...input, fileId, authorId: ctx.user.id });
    return { message: "Materyal eklendi." };
  },
});
export const deleteMaterial = command({
  name: "materials.delete", summary: "Materyali kaldırır",
  access: { ...staffRule, event: byMaterial, check: async (ctx, i) => {
    const [m] = await ctx.tx.select().from(t.materials).where(eq(t.materials.id, i.materialId));
    return canTeach(ctx, await byMaterial(ctx.tx, i), m!.trainingId);
  } },
  input: z.object({ materialId: uuid }),
  async run(ctx, input) { await ctx.tx.delete(t.materials).where(eq(t.materials.id, input.materialId)); return { message: "Kaldırıldı." }; },
});

export const askQuestion = command({
  name: "questions.ask", summary: "Eğitim hakkında soru sorar", access: { can: "participate", event: byTraining }, limit: [30, 3600], input: z.object({ trainingId: uuid, body: text(2000, 5) }),
  async run(ctx, input, { eventId }) {
    await ctx.tx.insert(t.questions).values({ ...input, authorId: ctx.user.id });
    const event = await getEvent(ctx.tx, eventId);
    const staff = await ctx.tx.select({ id: t.trainingStaff.userId }).from(t.trainingStaff).where(eq(t.trainingStaff.trainingId, input.trainingId));
    await notify(ctx.tx, staff.map((s) => s.id), { eventId, title: "Eğitiminize yeni soru", body: input.body.slice(0, 140), link: `/panel/${event.slug}/egitimler/${input.trainingId}` });
    return { message: "Sorunuz iletildi." };
  },
});
export const answerQuestion = command({
  name: "questions.answer", summary: "Soruyu yanıtlar",
  access: { ...staffRule, event: byQuestion, check: async (ctx, i) => {
    const [q] = await ctx.tx.select().from(t.questions).where(eq(t.questions.id, i.questionId));
    return canTeach(ctx, await byQuestion(ctx.tx, i), q!.trainingId);
  } },
  input: z.object({ questionId: uuid, answer: text(4000) }),
  async run(ctx, input, { eventId }) {
    const [q] = await ctx.tx.update(t.questions).set({ answer: input.answer, answeredBy: ctx.user.id, answeredAt: ctx.now }).where(eq(t.questions.id, input.questionId)).returning();
    const event = await getEvent(ctx.tx, eventId);
    await notify(ctx.tx, [q!.authorId], { eventId, title: "Sorunuz yanıtlandı", body: input.answer.slice(0, 140), link: `/panel/${event.slug}/egitimler/${q!.trainingId}` });
    return { message: "Yanıt gönderildi." };
  },
});
export const saveFeedback = command({
  name: "feedback.save", summary: "Eğitimi puanlar (eğitmen isim görmez)", access: { can: "participate", event: byTraining },
  input: z.object({ trainingId: uuid, rating: int(1, 5), comment: optText(1000) }),
  async run(ctx, input) {
    const [tr] = await ctx.tx.select().from(t.trainings).where(eq(t.trainings.id, input.trainingId));
    if (tr!.startsAt > ctx.now) throw conflict("Eğitim başlamadan değerlendirilemez.");
    await ctx.tx.insert(t.trainingFeedback).values({ ...input, userId: ctx.user.id }).onConflictDoUpdate({ target: [t.trainingFeedback.trainingId, t.trainingFeedback.userId], set: { rating: input.rating, comment: input.comment } });
    return { message: "Değerlendirmeniz kaydedildi." };
  },
});

export const reportActual = command({
  name: "trainings.reportActual", summary: "Gerçekleşen süreyi bildirir; ücret için organizatör onayı gerekir",
  access: { ...staffRule, event: byTraining, check: async (ctx, i) => canTeach(ctx, await byTraining(ctx.tx, i), i.trainingId) },
  input: z.object({ trainingId: uuid, minutes: int(0, 1440) }),
  async run(ctx, input) {
    const [tr] = await ctx.tx.select().from(t.trainings).where(eq(t.trainings.id, input.trainingId)).for("update");
    if (tr!.actualApprovedAt) throw conflict("Süre onaylandı; değişiklik için organizatör düzeltme kaydı açmalı.");
    if (tr!.startsAt > ctx.now) throw conflict("Eğitim henüz başlamadı.");
    await ctx.tx.update(t.trainings).set({ actualMinutes: input.minutes, actualReportedBy: ctx.user.id }).where(eq(t.trainings.id, input.trainingId));
    ctx.audit({ minutes: input.minutes });
    return { message: "Süre bildirildi, organizatör onayı bekleniyor." };
  },
});
