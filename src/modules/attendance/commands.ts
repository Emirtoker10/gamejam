import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { t, type Tx } from "@/db/client";
import { command, rolesOf, type UserCtx } from "@/lib/command";
import { randomToken } from "@/lib/crypto";
import { badInput, conflict, forbidden, notFound } from "@/lib/errors";
import { dateTime, int, optText, text, uuid } from "@/lib/input";
import { bySession, byTraining, getEvent, membersOf } from "../shared";
import { canTeach } from "../trainings/commands";
import { verifyQr } from "./rules";

const teaches = async (ctx: UserCtx, i: { sessionId: string }) => {
  const [s] = await ctx.tx.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.id, i.sessionId));
  return Boolean(s) && canTeach(ctx, await bySession(ctx.tx, i), s!.trainingId);
};
const access = { rule: "eğitimin eğitmeni/yardımcısı ya da organizatör", event: bySession, check: teaches } as const;

export const addSession = command({
  name: "attendance.addSession", summary: "Eğitime ek yoklama oturumu açar",
  access: { rule: "eğitimin eğitmeni/yardımcısı ya da organizatör", event: byTraining, check: async (ctx, i) => canTeach(ctx, await byTraining(ctx.tx, i), i.trainingId) },
  input: z.object({ trainingId: uuid, label: text(80), startsAt: dateTime }),
  async run(ctx, input) { await ctx.tx.insert(t.attendanceSessions).values({ ...input, qrSecret: randomToken() }); return { message: "Oturum eklendi." }; },
});

export const openQr = command({
  name: "attendance.openQr", summary: "QR yoklamayı süreli açar; önceki kodlar geçersizleşir", access, input: z.object({ sessionId: uuid, minutes: int(1, 240) }),
  async run(ctx, input) {
    await ctx.tx.update(t.attendanceSessions).set({ qrOpenUntil: new Date(+ctx.now + input.minutes * 60_000), qrSecret: randomToken() }).where(eq(t.attendanceSessions.id, input.sessionId));
    return { message: "QR yoklama açıldı." };
  },
});
export const closeQr = command({
  name: "attendance.closeQr", summary: "QR yoklamayı kapatır", access, input: z.object({ sessionId: uuid }),
  async run(ctx, input) { await ctx.tx.update(t.attendanceSessions).set({ qrOpenUntil: null }).where(eq(t.attendanceSessions.id, input.sessionId)); return { message: "QR yoklama kapandı." }; },
});

type Status = "present" | "late" | "excused" | "absent";
async function setStatus(tx: Tx, v: { sessionId: string; userId: string; status: Status; note: string; byId: string; method: "manual" | "qr" }) {
  const key = and(eq(t.attendance.sessionId, v.sessionId), eq(t.attendance.userId, v.userId));
  const [old] = await tx.select().from(t.attendance).where(key).for("update");
  if (old && old.status === v.status && old.note === v.note) return;
  const { byId, ...row } = v;
  await tx.insert(t.attendance).values(row).onConflictDoUpdate({ target: [t.attendance.sessionId, t.attendance.userId], set: { status: v.status, note: v.note, method: v.method, at: new Date() } });
  await tx.insert(t.attendanceHistory).values({ sessionId: v.sessionId, userId: v.userId, oldStatus: old?.status ?? null, newStatus: v.status, note: v.note, byId });
}

export const mark = command({
  name: "attendance.mark", summary: "Manuel yoklama; her değişiklik geçmişe yazılır", access,
  input: z.object({ sessionId: uuid, userId: uuid, status: z.enum(["present", "late", "excused", "absent"]), note: optText(300) }),
  async run(ctx, input, { eventId }) {
    if (!(await rolesOf(ctx.tx, input.userId, eventId)).includes("participant")) throw notFound("Katılımcı");
    if (input.status === "excused" && !input.note) throw badInput("Mazeret için açıklama yazın.", { note: "Mazereti yazın." });
    await setStatus(ctx.tx, { ...input, method: "manual", byId: ctx.user.id });
    ctx.audit({ userId: input.userId, status: input.status });
    return { message: "Yoklama kaydedildi." };
  },
});

export const markRest = command({
  name: "attendance.markRest", summary: "İşaretlenmemiş katılımcıları mazeretsiz devamsız yazar", access, input: z.object({ sessionId: uuid }),
  async run(ctx, input, { eventId }) {
    const people = await membersOf(ctx.tx, eventId, ["participant"]);
    const done = new Set((await ctx.tx.select({ id: t.attendance.userId }).from(t.attendance).where(eq(t.attendance.sessionId, input.sessionId))).map((r) => r.id));
    const rest = people.filter((p) => !done.has(p.id));
    for (const p of rest) await setStatus(ctx.tx, { sessionId: input.sessionId, userId: p.id, status: "absent", note: "", method: "manual", byId: ctx.user.id });
    return { message: `${rest.length} kişi devamsız yazıldı.` };
  },
});

export const checkIn = command({
  name: "attendance.checkIn", summary: "QR koduyla yoklama verir", limit: [20, 300],
  access: { can: "participate", event: (tx, i) => bySession(tx, { sessionId: i.token.split(".")[0] ?? "" }) },
  input: z.object({ token: z.string().min(40).max(120).refine((v) => uuid.safeParse(v.split(".")[0]).success, "Kod geçersiz.") }),
  async run(ctx, input, { eventId }) {
    const sessionId = input.token.split(".")[0]!;
    const [s] = await ctx.tx.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.id, sessionId));
    const cfg = (await getEvent(ctx.tx, eventId)).config.attendance;
    const verdict = verifyQr(input.token, s!.qrSecret, cfg.qrSeconds, +ctx.now);
    if (verdict === "invalid") throw forbidden("Kod geçersiz.");
    if (verdict === "expired" || !s!.qrOpenUntil || s!.qrOpenUntil < ctx.now) throw conflict("Kodun süresi dolmuş. Ekrandaki güncel kodu okutun.");
    const status = +ctx.now > +s!.startsAt + cfg.lateAfterMin * 60_000 ? "late" as const : "present" as const;
    // Yalın INSERT: mükerrer yoklamayı birincil anahtar reddeder, yarış durumu oluşmaz.
    await ctx.tx.insert(t.attendance).values({ sessionId, userId: ctx.user.id, status, method: "qr" });
    await ctx.tx.insert(t.attendanceHistory).values({ sessionId, userId: ctx.user.id, newStatus: status, note: "QR", byId: ctx.user.id });
    return { message: status === "late" ? "Yoklamanız “geç katıldı” olarak alındı." : "Yoklamanız alındı.", status };
  },
});
