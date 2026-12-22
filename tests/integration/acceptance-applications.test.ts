import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, t } from "@/db/client";
import type { SessionUser } from "@/lib/command";
import { deliverPending, mailer } from "@/lib/mail";
import { rankedApplications } from "@/modules/applications/queries";
import { runSchedule } from "@/modules/system/tasks";
import { apply, call, event, form, hours, lastLink, status, studentNo, user } from "./helpers";

let admin: SessionUser;
beforeAll(async () => { admin = await user("Admin", { isAdmin: true }); });

describe("Kabul testleri 01–05: başvuru, kontenjan, davet", () => {
  it("01 mükerrer başvuru engellenir (aynı öğrenci no, eş zamanlı da olsa)", async () => {
    const e = await event(admin);
    const no = studentNo();
    const people = await Promise.all(Array.from({ length: 6 }, () => user("Kopya")));
    const codes = await Promise.all(people.map(async (p) => status(call("applications.submit", await form(e.id, { studentNo: no }), p))));
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(5);
    expect(await db.select().from(t.applications).where(eq(t.applications.eventId, e.id))).toHaveLength(1);
  });

  it("01b aynı kişi süre içinde günceller, süre bitince güncelleyemez", async () => {
    const e = await event(admin);
    const { who, applicationId } = await apply(e.id);
    await call("applications.submit", await form(e.id, { grade: 2, transcript: undefined }), who);
    const [row] = await db.select().from(t.applications).where(eq(t.applications.id, applicationId));
    expect(row!.grade).toBe(2);
    await db.update(t.events).set({ applyClosesAt: hours(-1) }).where(eq(t.events.id, e.id));
    expect(await status(call("applications.submit", await form(e.id), who))).toBe(403);
  });

  it("02 son kontenjan için iki eş zamanlı kabul kotayı aşmaz", async () => {
    const e = await event(admin, { quotaProgrammer: 1 });
    const apps = await Promise.all(Array.from({ length: 5 }, () => apply(e.id)));
    const codes = await Promise.all(apps.map((a) => status(call("applications.decide", { applicationId: a.applicationId, status: "accepted", reason: "Uygun aday" }, admin))));
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    const invited = await db.select().from(t.invitations).innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId)).where(eq(t.applications.eventId, e.id));
    expect(invited).toHaveLength(1);
  });

  it("03 önceki ret tanınır ve öncelik puanı verir", async () => {
    const old = await event(admin, {}, "Eski Jam"), now = await event(admin, {}, "Yeni Jam");
    const no = studentNo();
    const first = await apply(old.id, { studentNo: no, grade: 1 });
    await call("applications.decide", { applicationId: first.applicationId, status: "rejected", reason: "Kontenjan doldu" }, admin);
    await call("applications.submit", await form(now.id, { studentNo: no, grade: 1 }), first.who);
    await apply(now.id, { grade: 1 });
    const { rows } = await rankedApplications(db, now, { page: 1, pageSize: 10 });
    expect(rows[0]).toMatchObject({ studentNo: no, returning: true, total: 5 });
    expect(rows[1]).toMatchObject({ returning: false, total: 0 });
  });

  it("04 e-posta hatasında kabul kaydı korunur ve tekrar gönderilir", async () => {
    const e = await event(admin);
    const { who, applicationId } = await apply(e.id);
    await deliverPending(100);
    await call("applications.decide", { applicationId, status: "accepted", reason: "Uygun aday" }, admin);
    const send = vi.spyOn(mailer, "send").mockRejectedValue(new Error("SMTP kapalı"));
    await deliverPending(100);
    let { mail } = await lastLink(who.email, "application_accepted");
    expect(mail).toMatchObject({ status: "queued", attempts: 1, lastError: "SMTP kapalı" });
    const [app] = await db.select().from(t.applications).where(eq(t.applications.id, applicationId));
    expect(app!.status).toBe("accepted");

    await db.update(t.emails).set({ status: "failed" }).where(eq(t.emails.id, mail.id));
    send.mockResolvedValue(undefined);
    await call("emails.retry", { emailId: mail.id }, admin);
    await deliverPending(100);
    ({ mail } = await lastLink(who.email, "application_accepted"));
    expect(mail.status).toBe("sent");
    expect(mail.secret).toBeNull();
    expect(send.mock.calls.at(-1)![0].text).toMatch(/giris\/parola\?devam=.*#[\w-]{40,}/);
    send.mockRestore();
  });

  it("05 aktivasyon bağlantısı bir kez kullanılır (eş zamanlı denemede de)", async () => {
    const e = await event(admin);
    const { who, applicationId } = await apply(e.id);
    await call("applications.decide", { applicationId, status: "accepted", reason: "Uygun aday" }, admin);
    const { token } = await lastLink(who.email, "application_accepted");
    const tryOnce = () => status(call("auth.setPassword", { token, password: "Kilim-Dokur-42" }, null));
    const codes = await Promise.all([tryOnce(), tryOnce(), tryOnce()]);
    expect(codes.sort()).toEqual([200, 400, 400]);
    expect(await tryOnce()).toBe(400);
    expect(await status(call("auth.login", { email: who.email, password: "Kilim-Dokur-42" }, null))).toBe(200);
  });

  it("süresi dolan davet kapanır ve sıradaki yedeğe geçer", async () => {
    const e = await event(admin, { quotaProgrammer: 1 });
    const a = await apply(e.id), b = await apply(e.id), c = await apply(e.id);
    await call("applications.decide", { applicationId: a.applicationId, status: "accepted", reason: "Uygun aday" }, admin);
    await call("applications.decide", { applicationId: b.applicationId, status: "reserve", reason: "Yedek aday" }, admin);
    await call("applications.decide", { applicationId: c.applicationId, status: "reserve", reason: "Yedek aday" }, admin);
    await db.update(t.invitations).set({ expiresAt: hours(-1) }).where(eq(t.invitations.applicationId, a.applicationId));
    await runSchedule(); await runSchedule();
    const inv = await db.select({ app: t.invitations.applicationId, status: t.invitations.status, id: t.invitations.id }).from(t.invitations).innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId)).where(eq(t.applications.eventId, e.id));
    expect(inv.find((i) => i.app === a.applicationId)!.status).toBe("expired");
    expect(inv.find((i) => i.app === b.applicationId)!.status).toBe("pending");
    expect(inv.some((i) => i.app === c.applicationId)).toBe(false);
    // Başkasının davetini yanıtlayamaz
    const id = inv.find((i) => i.app === b.applicationId)!.id;
    expect(await status(call("invitations.respond", { invitationId: id, accept: true }, c.who))).toBe(403);
    expect(await status(call("invitations.respond", { invitationId: id, accept: true }, b.who))).toBe(200);
    expect(await status(call("invitations.respond", { invitationId: id, accept: true }, b.who))).toBe(409);
    const members = await db.select().from(t.eventMembers).where(and(eq(t.eventMembers.eventId, e.id), eq(t.eventMembers.role, "participant")));
    expect(members.map((m) => m.userId)).toEqual([b.who.id]);
  });

  it("otomatik seçim puana, kontenjana ve öğrenci doğrulamasına uyar", async () => {
    const e = await event(admin, { quotaProgrammer: 2, quotaDesigner: 1 });
    const criteria = await db.select().from(t.criteria).where(and(eq(t.criteria.eventId, e.id), eq(t.criteria.scope, "application")));
    const list = [];
    for (const s of [10, 8, 6, 4]) {
      const a = await apply(e.id, { grade: 1 }); list.push(a);
      await call("applications.score", { applicationId: a.applicationId, scores: Object.fromEntries(criteria.map((c) => [c.id, s])), note: "" }, admin);
    }
    const unverified = await apply(e.id, { grade: 1 }, false);
    await call("applications.score", { applicationId: unverified.applicationId, scores: Object.fromEntries(criteria.map((c) => [c.id, 10])), note: "" }, admin);
    await call("applications.autoSelect", { eventId: e.id, reserves: 1, rejectRest: "on" }, admin);
    const rows = await db.select().from(t.applications).where(eq(t.applications.eventId, e.id));
    expect(list.map((a) => rows.find((r) => r.id === a.applicationId)!.status)).toEqual(["accepted", "accepted", "reserve", "rejected"]);
    expect(rows.find((r) => r.id === unverified.applicationId)!.status).toBe("submitted");
  });

  it("yalnızca BAÜN e-postası başvurabilir; dinamik zorunlu alan sunucuda denetlenir", async () => {
    const e = await event(admin);
    const outsider = await user("Dış", { email: "disaridan@example.com" });
    expect(await status(call("applications.submit", await form(e.id), outsider))).toBe(403);
    await call("form.saveField", { eventId: e.id, id: "", label: "Tişört bedeni", type: "select", options: "S, M, L", isRequired: "on", isEnabled: "on" }, admin);
    const s = await user("Öğr");
    expect(await status(call("applications.submit", await form(e.id), s))).toBe(422);
    expect(await status(call("applications.submit", await form(e.id, { answers: JSON.stringify({ "tisort-bedeni": "XXL" }) }), s))).toBe(422);
    expect(await status(call("applications.submit", await form(e.id, { answers: JSON.stringify({ "tisort-bedeni": "M" }) }), s))).toBe(200);
  });
});
