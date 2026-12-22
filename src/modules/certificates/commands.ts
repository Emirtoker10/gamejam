import { randomInt } from "node:crypto";
import { and, eq, isNotNull, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import { gather, t, type Exec, type Tx } from "@/db/client";
import { command } from "@/lib/command";
import { conflict } from "@/lib/errors";
import { reason, uuid } from "@/lib/input";
import { fill } from "@/lib/mail";
import { attendanceReport } from "../attendance/queries";
import { byCertificate, byEvent, getEvent, notify } from "../shared";

type Kind = "participant" | "instructor" | "assistant" | "jury" | "award";
type Candidate = { userId: string; kind: Kind; awardId?: string; awardName?: string };

/** Belgeyi kimin hak ettiği, etkinliğin belge ve devam koşullarından otomatik çıkarılır. */
export async function eligible(tx: Exec, eventId: string) {
  const event = await getEvent(tx, eventId);
  const cfg = event.config.certificates;
  const attendance = await attendanceReport(tx, eventId);
  const [teamsWithGame, staff, jurors, awards] = await gather(tx, [
    tx.selectDistinct({ userId: t.teamMembers.userId }).from(t.teamMembers).innerJoin(t.games, eq(t.games.teamId, t.teamMembers.teamId)).innerJoin(t.gameVersions, eq(t.gameVersions.gameId, t.games.id)).where(and(eq(t.teamMembers.eventId, eventId), isNull(t.teamMembers.leftAt))),
    tx.selectDistinct({ userId: t.trainingStaff.userId, role: t.trainingStaff.role }).from(t.trainingStaff).innerJoin(t.trainings, eq(t.trainings.id, t.trainingStaff.trainingId)).where(and(eq(t.trainings.eventId, eventId), lte(t.trainings.startsAt, new Date()))),
    tx.selectDistinct({ userId: t.juryReviews.jurorId }).from(t.juryReviews).innerJoin(t.games, eq(t.games.id, t.juryReviews.gameId)).where(and(eq(t.games.eventId, eventId), eq(t.juryReviews.status, "submitted"))),
    tx.select({ userId: t.teamMembers.userId, awardId: t.awards.id, awardName: t.awards.name }).from(t.awards).innerJoin(t.results, and(eq(t.results.eventId, t.awards.eventId), isNotNull(t.results.announcedAt)))
      .innerJoin(t.games, eq(t.games.id, t.awards.winnerGameId)).innerJoin(t.teamMembers, and(eq(t.teamMembers.teamId, t.games.teamId), isNull(t.teamMembers.leftAt))).where(eq(t.awards.eventId, eventId)),
  ]);
  const submitted = new Set(teamsWithGame.map((r) => r.userId));
  const skipped: { name: string; why: string }[] = [];
  const list: Candidate[] = [];
  for (const p of attendance.rows) {
    if (cfg.requireAttendance && p.standing === "failing") skipped.push({ name: p.name, why: `devam %${Math.round(p.rate ?? 0)}` });
    else if (cfg.requireSubmission && !submitted.has(p.userId)) skipped.push({ name: p.name, why: "oyun teslimi yok" });
    else list.push({ userId: p.userId, kind: "participant" });
  }
  list.push(...staff.map((s) => ({ userId: s.userId, kind: s.role })), ...jurors.map((j) => ({ userId: j.userId, kind: "jury" as const })), ...awards.map((a) => ({ ...a, kind: "award" as const })));
  return { list, skipped };
}

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const makeNumber = (year: number) => `BAUN-${year}-${Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("").replace(/(.{5})/, "$1-")}`;

export async function issueAll(tx: Tx, eventId: string) {
  const event = await getEvent(tx, eventId);
  const { list, skipped } = await eligible(tx, eventId);
  const [templates, [theme], existing] = await gather(tx, [
    tx.select().from(t.certificateTemplates).where(eq(t.certificateTemplates.eventId, eventId)), tx.select().from(t.eventThemes).where(eq(t.eventThemes.eventId, eventId)),
    tx.select().from(t.certificates).where(eq(t.certificates.eventId, eventId)),
  ]);
  // İptal edilmiş belge otomatik olarak yeniden verilmez; iptal kararı korunur.
  const has = new Set(existing.map((c) => `${c.userId}:${c.kind}:${c.awardId ?? ""}`));
  let issued = 0;
  for (const c of list) {
    if (has.has(`${c.userId}:${c.kind}:${c.awardId ?? ""}`)) continue;
    const tpl = templates.find((x) => x.kind === c.kind);
    const [user] = await tx.select().from(t.users).where(eq(t.users.id, c.userId));
    if (!tpl || !user || user.anonymizedAt) continue;
    const number = makeNumber(event.year);
    await tx.insert(t.certificates).values({
      number, eventId, userId: c.userId, kind: c.kind, awardId: c.awardId ?? null,
      snapshot: { name: user.name, title: tpl.title, body: fill(tpl.body, { etkinlik: event.name, odul: c.awardName ?? "", ad: user.name }), signatory: tpl.signatory, eventName: event.name, ground: theme!.ground, accent: theme!.accent, thread: theme!.thread },
    });
    await notify(tx, [c.userId], { eventId, title: `Belgeniz hazır: ${tpl.title}`, link: "/panel/belgeler" });
    issued++;
  }
  return { issued, skipped: skipped.length };
}

export const issue = command({
  name: "certificates.issue", summary: "Koşulu sağlayan herkese belge tanımlar", access: { can: "certificates.manage", event: byEvent }, input: z.object({ eventId: uuid }),
  async run(ctx, input) {
    const r = await issueAll(ctx.tx, input.eventId);
    ctx.audit(r);
    return { message: `${r.issued} yeni belge verildi${r.skipped ? `, ${r.skipped} katılımcı koşulu karşılamadı` : ""}.` };
  },
});
export const revoke = command({
  name: "certificates.revoke", summary: "Belgeyi gerekçeyle iptal eder", access: { can: "certificates.manage", event: byCertificate }, onArchived: true, input: z.object({ certificateId: uuid, reason }),
  async run(ctx, input) {
    const [c] = await ctx.tx.update(t.certificates).set({ revokedAt: ctx.now, revokeReason: input.reason }).where(and(eq(t.certificates.id, input.certificateId), isNull(t.certificates.revokedAt))).returning();
    if (!c) throw conflict("Belge zaten iptal edilmiş.");
    ctx.audit({ number: c.number, reason: input.reason });
    return { message: "Belge iptal edildi; doğrulama sayfasında geçersiz görünür." };
  },
});
