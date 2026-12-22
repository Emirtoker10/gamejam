import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { db, t } from "@/db/client";
import type { SessionUser } from "@/lib/command";
import { listPosts } from "@/modules/media/queries";
import { applicationCharts } from "@/modules/reports/queries";
import { runSchedule } from "@/modules/system/tasks";
import { apply, call, department, event, file, hours, member, pdf, status, team, user } from "./helpers";

/** Kabul senaryolarının dışında kalan her işlem: çalışır, sonucu veritabanında görünür, yetkisize kapalıdır. */
let admin: SessionUser, png: File;
beforeAll(async () => {
  admin = await user("Admin", { isAdmin: true });
  png = file(await sharp({ create: { width: 900, height: 600, channels: 3, background: "#b3262e" } }).png().toBuffer(), "gorsel.png", "image/png");
});
const mp4 = () => file(Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(64)]), "tanitim.mp4", "video/mp4");
const iso = (h: number) => hours(h).toISOString().slice(0, 16);
const one = async <T>(q: PromiseLike<T[]>) => (await q)[0]!;
const training = async (eventId: string, startsAt = hours(-3), instructor?: SessionUser) => {
  const { trainingId } = await call("trainings.save", { eventId, title: "Oyun döngüsü", location: "Lab 1", startsAt: iso(5), plannedMinutes: 120, instructors: JSON.stringify(instructor ? [instructor.id] : []) }, admin);
  await db.update(t.trainings).set({ startsAt }).where(eq(t.trainings.id, trainingId));
  return trainingId as string;
};

describe("01–02 hesap ve etkinlik", () => {
  it("yönetici hesap açar, pasifleştirir; pasif hesabın oturumu düşer; veri silme", async () => {
    await call("users.create", { email: "yeni@ogr.balikesir.edu.tr", name: "Yeni Kişi" }, admin);
    const u = await one(db.select().from(t.users).where(eq(t.users.email, "yeni@ogr.balikesir.edu.tr")));
    expect((await db.select().from(t.emails).where(eq(t.emails.toAddress, u.email))).length).toBe(1);
    const p = await user("Pasif");
    expect(await status(call("users.setFlags", { userId: p.id, isActive: false, isAdmin: false }, p))).toBe(403);
    await call("users.setFlags", { userId: p.id, isActive: false, isAdmin: false }, admin);
    expect((await one(db.select().from(t.users).where(eq(t.users.id, p.id)))).isActive).toBe(false);
    expect(await db.select().from(t.sessions).where(eq(t.sessions.userId, p.id))).toHaveLength(0);
    await call("users.erase", { userId: p.id }, admin);
    expect((await one(db.select().from(t.users).where(eq(t.users.id, p.id)))).name).not.toBe(p.name);
  });
  it("profil, parola değiştirme, oturum kapatma ve çıkış", async () => {
    const u = await user("Profil"), other = await one(db.insert(t.sessions).values({ userId: u.id, tokenHash: "baska-cihaz", expiresAt: hours(5) }).returning());
    await call("profile.update", { name: "Yeni Ad", phone: "0555 000 00 00", githubUrl: "https://github.com/ornek", portfolioUrl: "", avatar: png }, u);
    expect(await one(db.select().from(t.users).where(eq(t.users.id, u.id)))).toMatchObject({ name: "Yeni Ad", githubUrl: "https://github.com/ornek", avatarFileId: expect.any(String) });
    expect(await status(call("auth.revokeSession", { sessionId: other.id }, await user("Yabancı")))).toBe(404);
    await call("auth.revokeSession", { sessionId: other.id }, u);
    await call("auth.changePassword", { password: "Uzun-ve-guclu-9471" }, u);
    expect(await status(call("auth.changePassword", { current: "yanlis", password: "Baska-guclu-parola-22" }, u))).toBe(422);
    await call("auth.logout", {}, u);
    expect(await db.select().from(t.sessions).where(eq(t.sessions.userId, u.id))).toHaveLength(0);
  });
  it("etkinlik bilgileri, yayın durumu, tarih denetimi, ekip ve yeniden açma", async () => {
    const e = await event(admin);
    const base = { eventId: e.id, name: "Güncel Ad", year: 2026, isListed: "on", quotaProgrammer: 10, quotaDesigner: 5, applyOpensAt: iso(-48), applyClosesAt: iso(48), jamStartsAt: iso(200), jamEndsAt: iso(248) };
    expect(await status(call("events.update", { ...base, jamEndsAt: iso(100) }, admin))).toBe(422);
    await call("events.update", base, admin);
    await call("events.setStatus", { eventId: e.id, status: "draft" }, admin); await call("events.setStatus", { eventId: e.id, status: "published" }, admin);
    expect(await one(db.select().from(t.events).where(eq(t.events.id, e.id)))).toMatchObject({ name: "Güncel Ad", quotaProgrammer: 10, status: "published" });
    for (const [i, role] of (["organizer", "organizer", "instructor", "assistant", "jury"] as const).entries()) await call("members.add", { eventId: e.id, email: `ekip${i}@example.com`, name: "Ekip Kişisi", role }, admin);
    const team = await db.select().from(t.eventMembers).where(and(eq(t.eventMembers.eventId, e.id), eq(t.eventMembers.isActive, true)));
    expect(team.filter((m) => m.role === "organizer").length).toBeGreaterThanOrEqual(2);
    const jury = team.find((m) => m.role === "jury")!;
    await call("members.add", { eventId: e.id, email: "ekip4@example.com", name: "Ekip Kişisi", role: "instructor" }, admin); // aynı kişide iki rol
    await call("members.remove", { eventId: e.id, userId: jury.userId, role: "jury" }, admin);
    const left = (await db.select().from(t.eventMembers).where(and(eq(t.eventMembers.eventId, e.id), eq(t.eventMembers.userId, jury.userId), eq(t.eventMembers.isActive, true)))).map((m) => m.role);
    expect(left).toEqual(["instructor"]);
    await call("faq.save", { eventId: e.id, question: "Ücretli mi?", answer: "Hayır." }, admin);
    const faq = await one(db.select().from(t.faqs).where(eq(t.faqs.eventId, e.id))); await call("faq.delete", { id: faq.id }, admin);
    expect(await status(call("events.archive", { eventId: e.id }, admin))).toBe(422); // sonuçlar açıklanmadan arşivlenmez
    await db.update(t.events).set({ resultsAt: hours(-1) }).where(eq(t.events.id, e.id)); await call("events.archive", { eventId: e.id }, admin);
    expect(await status(call("faq.save", { eventId: e.id, question: "Soru", answer: "Yanıt" }, admin))).toBe(409);
    await call("events.reopen", { eventId: e.id, reason: "Eksik ödül eklenecek" }, admin);
    expect(await status(call("faq.save", { eventId: e.id, question: "Soru", answer: "Yanıt" }, admin))).toBe(200);
  });
});

describe("03–05 form, listeler, başvuru", () => {
  it("fakülte/bölüm ve form alanı ekleme, gizleme, silme; geri çekme", async () => {
    await call("lists.saveFaculty", { name: "Güzel Sanatlar Fakültesi" }, admin);
    const f = await one(db.select().from(t.faculties).where(eq(t.faculties.name, "Güzel Sanatlar Fakültesi")));
    await call("lists.saveDepartment", { facultyId: f.id, name: "Grafik" }, admin);
    const d = await one(db.select().from(t.departments).where(eq(t.departments.facultyId, f.id)));
    await call("lists.toggleDepartment", { departmentId: d.id }, admin);
    const e = await event(admin);
    expect(await status(apply(e.id, { departmentId: d.id }))).toBe(422); // gizli bölümle başvurulamaz
    await call("form.saveField", { eventId: e.id, label: "Tişört bedeni", type: "select", options: "S\nM\nL", isRequired: "on", isEnabled: "on" }, admin);
    const field = await one(db.select().from(t.formFields).where(and(eq(t.formFields.eventId, e.id), eq(t.formFields.label, "Tişört bedeni"))));
    expect(await status(apply(e.id))).toBe(422);
    await call("form.deleteField", { id: field.id }, admin);
    const a = await apply(e.id);
    expect(await status(call("applications.withdraw", { applicationId: a.applicationId }, await user("Yabancı")))).toBe(403);
    await call("applications.withdraw", { applicationId: a.applicationId }, a.who);
    expect((await one(db.select().from(t.applications).where(eq(t.applications.id, a.applicationId)))).status).toBe("withdrawn");
    expect(await department()).toBeTruthy();
  });
});

describe("19 rapor süzgeci", () => {
  it("grafikler kategori, sınıf ve fakülteye göre süzülür; bozuk değer boş döner", async () => {
    const e = await event(admin); await apply(e.id); await apply(e.id, { grade: 2 }); await apply(e.id, { grade: 2, category: "designer" });
    const sum = async (f = {}) => (await applicationCharts(db, e.id, f)).status.reduce((n, x) => n + x.value, 0), [d] = await db.select().from(t.departments).where(eq(t.departments.id, await department()));
    expect([await sum(), await sum({ grade: "2" }), await sum({ grade: "2", category: "designer" }), await sum({ facultyId: d!.facultyId }), await sum({ facultyId: "x' or 1=1" })]).toEqual([3, 2, 1, 3, 0]);
  });
});

describe("06–08 eğitim ve yoklama", () => {
  it("altı tür materyal, soru, yanıt, değerlendirme, program değişikliği bildirimi", async () => {
    const e = await event(admin), ins = await member(e.id, "instructor"), p = await member(e.id, "participant"), id = await training(e.id, hours(-3), ins);
    for (const m of [{ kind: "note", body: "Not metni" }, { kind: "slides", file: pdf() }, { kind: "pdf", file: pdf() }, { kind: "code", url: "https://github.com/ornek/kod" }, { kind: "video", file: mp4() }, { kind: "link", url: "https://example.com" }])
      expect(await status(call("materials.add", { trainingId: id, title: `Materyal ${m.kind}`, ...m }, ins)), m.kind).toBe(200);
    const materials = await db.select().from(t.materials).where(eq(t.materials.trainingId, id)); expect(materials).toHaveLength(6);
    expect(await status(call("materials.delete", { materialId: materials[0]!.id }, p))).toBe(403);
    await call("materials.delete", { materialId: materials[0]!.id }, ins);
    await call("questions.ask", { trainingId: id, body: "Delta zaman nedir?" }, p);
    const q = await one(db.select().from(t.questions).where(eq(t.questions.trainingId, id)));
    await call("questions.answer", { questionId: q.id, answer: "İki kare arasındaki süre." }, ins);
    await call("feedback.save", { trainingId: id, rating: 4, comment: "Güzeldi" }, p); await call("feedback.save", { trainingId: id, rating: 5 }, p);
    expect(await db.select().from(t.trainingFeedback).where(eq(t.trainingFeedback.trainingId, id))).toMatchObject([{ rating: 5 }]);
    await call("trainings.save", { eventId: e.id, trainingId: id, title: "Oyun döngüsü", location: "Lab 2", startsAt: iso(30), plannedMinutes: 90, instructors: JSON.stringify([ins.id]) }, admin);
    const titles = (await db.select().from(t.notifications).where(eq(t.notifications.userId, p.id))).map((n) => n.title);
    expect(titles.some((x) => x.startsWith("Program değişti"))).toBe(true);
    await call("notifications.readAll", {}, p);
    expect((await db.select().from(t.notifications).where(eq(t.notifications.userId, p.id))).every((n) => n.readAt)).toBe(true);
  });
  it("ek yoklama oturumu ve kalanları devamsız yazma", async () => {
    const e = await event(admin), ins = await member(e.id, "instructor"), [a, b] = [await member(e.id, "participant"), await member(e.id, "participant")], id = await training(e.id, hours(-3), ins);
    await call("attendance.addSession", { trainingId: id, label: "Öğleden sonra", startsAt: iso(-1) }, ins);
    const s = await one(db.select().from(t.attendanceSessions).where(and(eq(t.attendanceSessions.trainingId, id), eq(t.attendanceSessions.label, "Öğleden sonra"))));
    await call("attendance.mark", { sessionId: s.id, userId: a.id, status: "excused", note: "Rapor" }, ins); await call("attendance.markRest", { sessionId: s.id }, ins);
    expect(Object.fromEntries((await db.select().from(t.attendance).where(eq(t.attendance.sessionId, s.id))).map((r) => [r.userId, r.status]))).toEqual({ [a.id]: "excused", [b.id]: "absent" });
  });
});

describe("09–11 girdiler, takım, destek", () => {
  it("girdi, takım profili, taşıma, görev ve destek talebi", async () => {
    const e = await event(admin, { inputsDueAt: hours(5) }), [a, b] = [await member(e.id, "participant"), await member(e.id, "participant")], ins = await member(e.id, "instructor");
    const values = JSON.stringify({ kavram: ["su", "taş"], renk: ["#112233", "#ddeeff"], cumle: ["Nehir geri akar."] });
    await call("inputs.save", { eventId: e.id, values }, a); expect(await db.select().from(t.creativeInputs).where(eq(t.creativeInputs.eventId, e.id))).toHaveLength(1);
    await db.update(t.events).set({ inputsDueAt: hours(-1) }).where(eq(t.events.id, e.id)); expect(await status(call("inputs.save", { eventId: e.id, values }, a))).toBe(409);
    const [t1, t2] = [await team(e.id, [a]), await team(e.id, [b])];
    await call("teams.update", { teamId: t1.id, name: "Yeni Takım", about: "Hakkımızda", repoUrl: "https://github.com/ornek/oyun", logo: png }, a);
    expect(await status(call("teams.update", { teamId: t1.id, name: "Ele geçirildi" }, b))).toBe(403);
    await call("teams.setDuty", { teamId: t1.id, duty: "Ses" }, a);
    await call("tasks.add", { teamId: t1.id, title: "Menü", assigneeId: a.id }, a); const task = await one(db.select().from(t.teamTasks).where(eq(t.teamTasks.teamId, t1.id)));
    expect(await status(call("tasks.delete", { taskId: task.id }, b))).toBe(403); await call("tasks.delete", { taskId: task.id }, a);
    await call("support.create", { teamId: t1.id, title: "Çarpışma", body: "Duvardan geçiyor" }, a); const sup = await one(db.select().from(t.supportRequests).where(eq(t.supportRequests.teamId, t1.id)));
    await call("support.handle", { supportId: sup.id, action: "take" }, ins); await call("support.handle", { supportId: sup.id, action: "resolve", resolution: "Adım küçültüldü" }, ins);
    expect((await one(db.select().from(t.supportRequests).where(eq(t.supportRequests.id, sup.id)))).status).toBe("resolved");
    await call("teams.move", { eventId: e.id, userId: a.id, toTeamId: t2.id, reason: "Denge için" }, admin);
    expect(await status(call("teams.setDuty", { teamId: t1.id, duty: "Ses" }, a))).toBe(403); expect(await status(call("teams.setDuty", { teamId: t2.id, duty: "Ses" }, a))).toBe(200);
  });
});

describe("13–17 ödül, duyuru, medya, belge, organizasyon", () => {
  it("elle verilen ödül", async () => {
    const e = await event(admin), tm = await team(e.id, [await member(e.id, "participant")]);
    const g = await one(db.insert(t.games).values({ eventId: e.id, teamId: tm.id, slug: tm.slug, title: "Oyun" }).returning());
    await call("awards.save", { eventId: e.id, name: "Jüri özel", basis: "manual" }, admin); const a = await one(db.select().from(t.awards).where(and(eq(t.awards.eventId, e.id), eq(t.awards.name, "Jüri özel"))));
    await call("awards.setWinner", { awardId: a.id, gameId: g.id }, admin); expect((await one(db.select().from(t.awards).where(eq(t.awards.id, a.id)))).winnerGameId).toBe(g.id);
    await call("awards.delete", { awardId: a.id }, admin);
  });
  it("planlı duyuru zamanında ve yalnızca seçilen role gider; hatırlatmalar bir kez gider", async () => {
    const e = await event(admin, { inputsDueAt: hours(5), applyClosesAt: hours(5) }), p = await member(e.id, "participant"), j = await member(e.id, "jury"), ap = await apply(e.id);
    await call("announcements.save", { eventId: e.id, title: "Yarın görüşürüz", body: "Saat 9", audience: JSON.stringify(["participant"]), sendEmail: "on", publishAt: iso(30) }, admin);
    const row = await one(db.select().from(t.announcements).where(eq(t.announcements.eventId, e.id))); expect(row.publishedAt).toBeNull();
    await db.update(t.announcements).set({ publishAt: hours(-1) }).where(eq(t.announcements.id, row.id)); await runSchedule(); await runSchedule();
    const got = async (id: string) => (await db.select().from(t.notifications).where(eq(t.notifications.userId, id))).map((n) => n.title);
    expect((await got(p.id)).filter((x) => x === "Yarın görüşürüz")).toHaveLength(1); expect(await got(j.id)).not.toContain("Yarın görüşürüz");
    expect((await got(p.id)).filter((x) => x === "Yaratıcı girdileriniz eksik")).toHaveLength(1); expect((await got(ap.who.id)).filter((x) => x === "Başvurular kapanıyor")).toHaveLength(1);
    await call("announcements.delete", { id: row.id }, admin);
  });
  it("fotoğraf ve video, albüm, etiket, beğeni, yorum, bildirim ve moderasyon", async () => {
    const e = await event(admin), a = await member(e.id, "participant"), b = await member(e.id, "participant"), tm = await team(e.id, [b]);
    await call("albums.save", { eventId: e.id, title: "1. gün" }, admin); const al = await one(db.select().from(t.albums).where(eq(t.albums.eventId, e.id)));
    const { postId } = await call("posts.create", { eventId: e.id, file: png, caption: "İlk gün", visibility: "public", albumId: al.id, users: JSON.stringify([b.id]), teams: JSON.stringify([tm.id]) }, a);
    const v = await call("posts.create", { eventId: e.id, file: mp4(), visibility: "event" }, a);
    await call("posts.like", { postId }, b); await call("comments.add", { postId, body: "Harika" }, b); await call("posts.report", { postId, reason: "Uygunsuz görünüyor" }, b);
    const seen = async (over = {}) => (await listPosts(db, { eventId: e.id, publicOnly: false, viewerId: b.id, ...over })).posts;
    expect((await seen()).find((x) => x.id === postId)).toMatchObject({ likes: 1, liked: true, openReports: 1, album: "1. gün", comments: [{ body: "Harika" }] });
    expect((await seen()).find((x) => x.id === postId)!.tags).toHaveLength(2);
    expect((await seen({ publicOnly: true })).map((x) => x.id)).toEqual([postId]); expect((await seen({ albumId: al.id })).map((x) => x.id)).toEqual([postId]); expect(await seen({ day: "2020-01-01" })).toHaveLength(0);
    const c = await one(db.select().from(t.comments).where(eq(t.comments.postId, postId))); expect(await status(call("comments.hide", { commentId: c.id }, b))).toBe(403);
    await call("comments.hide", { commentId: c.id }, admin); await call("posts.moderate", { postId, hide: true }, admin); expect((await seen()).map((x) => x.id)).toEqual([v.postId]);
    expect(await status(call("posts.delete", { postId: v.postId }, b))).toBe(403); await call("posts.delete", { postId: v.postId }, a);
  });
  it("e-posta ve belge şablonları", async () => {
    const e = await event(admin);
    await call("templates.saveEmail", { eventId: e.id, key: "application_accepted", subject: "Kabul edildiniz", body: "Merhaba {{ad}}, {{link}}" }, admin);
    await call("templates.saveCertificate", { eventId: e.id, kind: "participant", title: "Katılım Belgesi", body: "{ad} katıldı", signatory: "Dekan" }, admin);
    expect(await db.select().from(t.emailTemplates).where(eq(t.emailTemplates.eventId, e.id))).toMatchObject([{ subject: "Kabul edildiniz" }]);
  });
  it("sponsor, bütçe, ekipman, alan, ikram ve organizasyon görevi", async () => {
    const e = await event(admin), tm = await team(e.id, [await member(e.id, "participant")]), org = await member(e.id, "organizer"), eventId = e.id;
    await call("sponsors.save", { eventId, name: "Sponsor", url: "https://example.com", tier: "Altın", cashAmount: "5000", inKind: "10 lisans", inKindValue: "1200,50", logo: png }, org);
    await call("budget.save", { eventId, direction: "expense", category: "Basım", planned: "500", actual: "450,75" }, org);
    await call("equipment.save", { eventId, name: "Dizüstü", quantity: 3 }, org); await call("workspaces.save", { eventId, name: "Lab 1", capacity: 12 }, org);
    await call("meals.save", { eventId, servedAt: iso(5), name: "Öğle", headcount: 30, unitCost: "120" }, org); await call("orgTasks.save", { eventId, title: "Salon ayarla", assigneeId: org.id, dueAt: iso(9) }, org);
    const [s, b, eq1, w, m, o] = [await one(db.select().from(t.sponsors).where(eq(t.sponsors.eventId, eventId))), await one(db.select().from(t.budgetEntries).where(eq(t.budgetEntries.eventId, eventId))), await one(db.select().from(t.equipment).where(eq(t.equipment.eventId, eventId))),
      await one(db.select().from(t.workspaces).where(eq(t.workspaces.eventId, eventId))), await one(db.select().from(t.meals).where(eq(t.meals.eventId, eventId))), await one(db.select().from(t.orgTasks).where(eq(t.orgTasks.eventId, eventId)))];
    expect(await status(call("equipment.allocate", { id: eq1.id, teamId: tm.id, quantity: 4 }, org))).toBeGreaterThanOrEqual(409); await call("equipment.allocate", { id: eq1.id, teamId: tm.id, quantity: 2 }, org);
    await call("workspaces.assign", { eventId, teamId: tm.id, workspaceId: w.id }, org); expect((await one(db.select().from(t.teams).where(eq(t.teams.id, tm.id)))).workspaceId).toBe(w.id);
    await call("orgTasks.setStatus", { id: o.id, status: "done" }, org);
    for (const [name, id] of [["sponsors", s.id], ["budget", b.id], ["equipment", eq1.id], ["workspaces", w.id], ["meals", m.id], ["orgTasks", o.id]] as const) expect(await status(call(`${name}.delete`, { id }, org)), name).toBe(200);
    await call("fees.saveRate", { eventId, role: "assistant", hourly: "300" }, org); const r = await one(db.select().from(t.feeRates).where(eq(t.feeRates.eventId, eventId))); await call("fees.deleteRate", { id: r.id }, org);
  });
});
