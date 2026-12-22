import { and, eq, isNull } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db, t } from "@/db/client";
import type { SessionUser } from "@/lib/command";
import { canReadFile } from "@/modules/files/access";
import { qrToken } from "@/modules/attendance/rules";
import { attendanceReport } from "@/modules/attendance/queries";
import { deadlineFor, readJamTheme } from "@/modules/jam/commands";
import { apply, call, event, hours, member, status, team, user, zip, file } from "./helpers";

let admin: SessionUser;
beforeAll(async () => { admin = await user("Admin", { isAdmin: true }); });
const training = async (eventId: string, startsAt = hours(-0.05)) => (await call("trainings.save", { eventId, title: "Oynanış döngüsü", startsAt, plannedMinutes: 120 }, admin)).trainingId as string;

describe("Kabul testleri 06–09: erişim ve yoklama", () => {
  it("06 başkasının transkripti okunamaz", async () => {
    const e = await event(admin), other = await event(admin);
    const a = await apply(e.id), b = await apply(e.id);
    const [row] = await db.select().from(t.applications).innerJoin(t.files, eq(t.files.id, t.applications.transcriptFileId)).where(eq(t.applications.id, a.applicationId));
    const f = row!.files;
    expect(await canReadFile(db, a.who, f)).toBe(true);
    expect(await canReadFile(db, b.who, f)).toBe(false);
    expect(await canReadFile(db, null, f)).toBe(false);
    expect(await canReadFile(db, await member(e.id, "organizer"), f)).toBe(true);
    for (const role of ["jury", "instructor", "participant"] as const) expect(await canReadFile(db, await member(e.id, role), f)).toBe(false);
    expect(await canReadFile(db, await member(other.id, "organizer"), f)).toBe(false);
  });

  it("07 başka etkinliğin organizatörü bu etkinliğin kaynaklarına dokunamaz (BOLA)", async () => {
    const mine = await event(admin), other = await event(admin);
    const org = await member(mine.id, "organizer");
    const { applicationId } = await apply(other.id);
    const trainingId = await training(other.id);
    expect(await status(call("applications.decide", { applicationId, status: "rejected", reason: "Yetkisiz deneme" }, org))).toBe(403);
    expect(await status(call("applications.score", { applicationId, scores: "{}", note: "" }, org))).toBe(403);
    expect(await status(call("trainings.delete", { trainingId }, org))).toBe(403);
    // Kendi etkinlik kimliğiyle başka etkinliğin kaynağını karıştırma
    expect(await status(call("trainings.save", { eventId: mine.id, trainingId, title: "Ele geçirme", startsAt: hours(1), plannedMinutes: 60 }, org))).toBe(422);
    expect(await status(call("fees.saveRate", { eventId: mine.id, role: "instructor", trainingId, hourly: "1" }, org))).toBe(422);
    expect(await status(call("events.updateConfig", { eventId: other.id, config: "{}" }, org))).toBe(403);
  });

  it("08 süresi dolmuş, sahte ve kapatılmış QR reddedilir", async () => {
    const e = await event(admin), p = await member(e.id, "participant");
    const [s] = await db.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.trainingId, await training(e.id)));
    await call("attendance.openQr", { sessionId: s!.id, minutes: 10 }, admin);
    const [open] = await db.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.id, s!.id));
    const at = (ms: number) => qrToken(s!.id, open!.qrSecret, 30, Date.now() + ms);
    expect(await status(call("attendance.checkIn", { token: at(-90_000) }, p))).toBe(409);
    expect(await status(call("attendance.checkIn", { token: qrToken(s!.id, "sahte", 30) }, p))).toBe(403);
    expect(await status(call("attendance.checkIn", { token: at(0) }, await user("Yabancı")))).toBe(403);
    await call("attendance.closeQr", { sessionId: s!.id }, admin);
    expect(await status(call("attendance.checkIn", { token: at(0) }, p))).toBe(409);
  });

  it("09 mükerrer yoklama reddedilir; geç kalan ve değişiklik geçmişi kaydedilir", async () => {
    const e = await event(admin), p = await member(e.id, "participant"), late = await member(e.id, "participant");
    const [s] = await db.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.trainingId, await training(e.id)));
    await call("attendance.openQr", { sessionId: s!.id, minutes: 10 }, admin);
    const [open] = await db.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.id, s!.id));
    const token = () => qrToken(s!.id, open!.qrSecret, 30);
    const codes = await Promise.all([1, 2, 3].map(() => status(call("attendance.checkIn", { token: token() }, p))));
    expect(codes.sort()).toEqual([200, 409, 409]);
    await db.update(t.attendanceSessions).set({ startsAt: hours(-1) }).where(eq(t.attendanceSessions.id, s!.id));
    expect((await call("attendance.checkIn", { token: token() }, late)).status).toBe("late");
    expect(await status(call("attendance.mark", { sessionId: s!.id, userId: late.id, status: "excused" }, admin))).toBe(422);
    await call("attendance.mark", { sessionId: s!.id, userId: late.id, status: "excused", note: "Sağlık raporu" }, admin);
    const history = await db.select().from(t.attendanceHistory).where(eq(t.attendanceHistory.userId, late.id)).orderBy(t.attendanceHistory.at);
    expect(history.map((h) => [h.oldStatus, h.newStatus])).toEqual([[null, "late"], ["late", "excused"]]);
    const { rows } = await attendanceReport(db, e.id);
    expect(rows.find((r) => r.userId === p.id)).toMatchObject({ rate: 100, standing: "ok" });
    expect(rows.find((r) => r.userId === late.id)).toMatchObject({ rate: null, standing: "unknown" });
  });
});

describe("Kabul testleri 10–13: takım ve yarışma", () => {
  it("10 yetersiz tasarımcıda takım üretilmez, yeterliyse kurala uyar", async () => {
    const e = await event(admin);
    await call("events.updateConfig", { eventId: e.id, config: JSON.stringify({ teams: { count: 2, programmers: 2, designers: 1 } }) }, admin);
    for (let i = 0; i < 4; i++) await member(e.id, "participant");
    await member(e.id, "participant", "designer");
    await expect(call("teams.preview", { eventId: e.id }, admin)).rejects.toMatchObject({ status: 422, message: expect.stringContaining("tasarımcı: gereken 2, mevcut 1") });
    expect(await db.select().from(t.teamRuns).where(eq(t.teamRuns.eventId, e.id))).toHaveLength(0);
    await member(e.id, "participant", "designer");
    const { runId } = await call("teams.preview", { eventId: e.id }, admin);
    await call("teams.apply", { runId }, admin);
    const rows = await db.select().from(t.teamMembers).where(eq(t.teamMembers.eventId, e.id));
    for (const id of new Set(rows.map((r) => r.teamId))) expect(rows.filter((r) => r.teamId === id).map((r) => r.category).sort()).toEqual(["designer", "programmer", "programmer"]);
    expect(await status(call("teams.apply", { runId }, admin))).toBe(409);
  });

  it("11 yarışma teması zamanından önce okunamaz ve hiçbir kayda sızmaz", async () => {
    const e = await event(admin), p = await member(e.id, "participant");
    await call("jam.setTheme", { eventId: e.id, jamTheme: "Gizli-Tema-7731", revealAt: hours(5) }, admin);
    expect(await status(call("jam.setTheme", { eventId: e.id, jamTheme: "x", revealAt: hours(5) }, p))).toBe(403);
    expect(await readJamTheme(db, e.id)).toEqual({ state: "hidden", revealAt: expect.any(Date) });
    expect(await readJamTheme(db, e.id, { now: hours(6) })).toMatchObject({ state: "revealed", theme: "Gizli-Tema-7731" });
    const leaks = JSON.stringify([await db.select().from(t.auditLogs), await db.select().from(t.notifications), await db.select().from(t.events)]);
    expect(leaks).not.toContain("Gizli-Tema-7731");
  });

  it("12 ayrılan üyenin etkinlik ve takım yetkileri anında biter", async () => {
    const e = await event(admin, { jamStartsAt: hours(-1), jamEndsAt: hours(5) });
    const a = await member(e.id, "participant"), b = await member(e.id, "participant");
    const tm = await team(e.id, [a, b]);
    await call("tasks.add", { teamId: tm.id, title: "Ana menü", assigneeId: b.id }, a);
    expect(await status(call("devlog.add", { teamId: tm.id, title: "Gün 1", body: "Prototip" }, b))).toBe(200);
    await call("participants.remove", { eventId: e.id, userId: b.id, reason: "Sağlık nedeniyle ayrıldı" }, admin);
    expect(await status(call("devlog.add", { teamId: tm.id, title: "Gün 2", body: "x" }, b))).toBe(403);
    expect(await status(call("posts.create", { eventId: e.id, file: file("x", "a.png") }, b))).toBe(403);
    const [task] = await db.select().from(t.teamTasks).where(eq(t.teamTasks.teamId, tm.id));
    expect(task!.assigneeId).toBeNull();
    expect(await db.select().from(t.teamMembers).where(and(eq(t.teamMembers.teamId, tm.id), isNull(t.teamMembers.leftAt)))).toHaveLength(1);
    expect(await db.select().from(t.teamChanges).where(eq(t.teamChanges.eventId, e.id))).toHaveLength(1);
  });

  it("13 süre sonrası teslim engellenir; takıma özel gerekçeli uzatma geçerlidir", async () => {
    const e = await event(admin, { jamStartsAt: hours(-10), jamEndsAt: hours(1) });
    const a = await member(e.id, "participant"), tm = await team(e.id, [a]);
    await call("games.save", { teamId: tm.id, title: "Oyun" }, a);
    const pack = await zip({ "index.html": "<h1>v</h1>" });
    // Eş zamanlı iki teslim ardışık sürüm numarası alır
    const both = await Promise.all([1, 2].map(() => call("games.submitVersion", { teamId: tm.id, file: file(pack, "oyun.zip") }, a)));
    expect(both.map((b) => b.number).sort()).toEqual([1, 2]);
    await db.update(t.events).set({ jamEndsAt: hours(-1) }).where(eq(t.events.id, e.id));
    for (const [name, input] of [["games.submitVersion", { teamId: tm.id, file: file(pack, "oyun.zip") }], ["games.save", { teamId: tm.id, title: "Değişti" }], ["games.finalize", { versionId: both[0].versionId }]] as const)
      expect(await status(call(name, input, a))).toBe(409);
    expect(await status(call("jam.extend", { eventId: e.id, teamId: tm.id, newEnd: hours(2), reason: "abc" }, admin))).toBe(422);
    await call("jam.extend", { eventId: e.id, teamId: tm.id, newEnd: hours(2), reason: "Elektrik kesintisi" }, admin);
    expect(await status(call("games.submitVersion", { teamId: tm.id, file: file(pack, "oyun.zip") }, a))).toBe(200);
    const [fresh] = await db.select().from(t.teams).where(eq(t.teams.id, tm.id));
    expect(deadlineFor({ jamEndsAt: hours(-1) }, fresh!)!.getTime()).toBeGreaterThan(Date.now());
  });
});
