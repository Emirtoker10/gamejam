import { createServer } from "node:http";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db, t } from "@/db/client";
import { rolesOf, type SessionUser } from "@/lib/command";
import { listEarnings } from "@/modules/finance/queries";
import { runJobs } from "@/modules/system/tasks";
import { inspectZip } from "@/modules/jam/archive-file";
import { playUrl, verifyPlay } from "@/modules/jam/play";
import { apply, call, event, file, hours, member, PDF, status, team, user, zip } from "./helpers";

let admin: SessionUser;
beforeAll(async () => { admin = await user("Admin", { isAdmin: true }); });

async function finished(voting = true) {
  const e = await event(admin, { jamStartsAt: hours(-50), jamEndsAt: hours(-2), votingOpensAt: hours(-1), votingClosesAt: hours(voting ? 5 : -0.5) });
  const people = [await member(e.id, "participant"), await member(e.id, "participant")];
  const games = [];
  for (const p of people) {
    const tm = await team(e.id, [p]);
    const [g] = await db.insert(t.games).values({ eventId: e.id, teamId: tm.id, slug: tm.slug, title: `Oyun ${tm.name}`, status: "published" }).returning();
    await db.insert(t.gameVersions).values({ gameId: g!.id, number: 1, downloadUrl: "https://example.com/oyun.zip" });
    games.push(g!);
  }
  const criteria = await db.select().from(t.criteria).where(and(eq(t.criteria.eventId, e.id), eq(t.criteria.scope, "jury")));
  const scores = (n: number) => JSON.stringify(Object.fromEntries(criteria.map((c) => [c.id, n])));
  return { e, people, games, criteria, scores };
}

describe("Kabul testleri 14–18: jüri ve hakediş", () => {
  it("14 jüri başka jürinin puanını değiştiremez; onaylı değerlendirme kilitlidir", async () => {
    const { e, games, scores } = await finished();
    const [j1, j2] = [await member(e.id, "jury"), await member(e.id, "jury")];
    const gameId = games[0]!.id;
    await call("reviews.save", { gameId, scores: scores(9), feedback: "Akıcı oynanış, güçlü fikir.", submit: true }, j1);
    await call("reviews.save", { gameId, scores: scores(2), feedback: "", submit: false, jurorId: j1.id }, j2);
    const rows = await db.select().from(t.juryReviews).innerJoin(t.juryScores, eq(t.juryScores.reviewId, t.juryReviews.id)).where(eq(t.juryReviews.gameId, gameId));
    expect(new Set(rows.filter((r) => r.jury_reviews.jurorId === j1.id).map((r) => r.jury_scores.score))).toEqual(new Set([9]));
    expect(await status(call("reviews.save", { gameId, scores: scores(1), feedback: "Fikrimi değiştirdim.", submit: true }, j1))).toBe(409);
    expect(await status(call("reviews.reopen", { reviewId: rows[0]!.jury_reviews.id, reason: "Kendim açayım" }, j2))).toBe(403);
    // Organizatör ve sistem yöneticisi jüri adına puan giremez
    expect(await status(call("reviews.save", { gameId, scores: scores(10), feedback: "", submit: false }, admin))).toBe(403);
    const outside = await finished();
    expect(await status(call("reviews.save", { gameId: outside.games[0]!.id, scores: scores(10), feedback: "", submit: false }, j1))).toBe(403);
  });

  it("15 hatalı ağırlıklar ve aralık dışı puan reddedilir", async () => {
    const e = await event(admin);
    const rows = (w: number[]) => JSON.stringify(w.map((weight, i) => ({ id: null, name: `Ölçüt ${i}`, hint: "", weight, minScore: 0, maxScore: 10 })));
    expect(await status(call("criteria.save", { eventId: e.id, scope: "jury", rows: rows([50, 40]) }, admin))).toBe(422);
    expect(await status(call("criteria.save", { eventId: e.id, scope: "jury", rows: rows([120, -20]) }, admin))).toBe(422);
    expect(await status(call("criteria.save", { eventId: e.id, scope: "jury", rows: rows([60, 40]) }, admin))).toBe(200);
    const f = await finished(), j = await member(f.e.id, "jury");
    expect(await status(call("reviews.save", { gameId: f.games[0]!.id, scores: f.scores(11), feedback: "", submit: false }, j))).toBe(422);
  });

  it("16–18 onaylı hakediş tarifeden etkilenmez, düzeltme denetlenir, başkasının ücreti okunamaz", async () => {
    const e = await event(admin);
    const ins = await member(e.id, "instructor"), asst = await member(e.id, "assistant");
    await call("fees.saveRate", { eventId: e.id, role: "instructor", hourly: "600" }, admin);
    await call("fees.saveRate", { eventId: e.id, role: "assistant", hourly: "250,50" }, admin);
    const { trainingId } = await call("trainings.save", { eventId: e.id, title: "Shader", startsAt: hours(-3), plannedMinutes: 120, instructors: [ins.id], assistants: [asst.id] }, admin);
    await call("trainings.reportActual", { trainingId, minutes: 100 }, ins);
    expect(await status(call("trainings.approveActual", { trainingId, minutes: 100 }, ins))).toBe(403);
    await call("trainings.approveActual", { trainingId, minutes: 90 }, admin);
    const mine = async (u: SessionUser) => (await listEarnings(db, { userId: u.id }))[0]!;
    expect(await mine(ins)).toMatchObject({ minutes: 90, amount: 900, status: "pending" });
    expect((await mine(asst)).amount).toBe(375.75);
    await call("earnings.approve", { earningId: (await mine(ins)).id }, admin);
    await call("fees.saveRate", { eventId: e.id, role: "instructor", hourly: "1000" }, admin);
    await call("fees.saveRate", { eventId: e.id, role: "assistant", hourly: "300" }, admin);
    expect(await mine(ins)).toMatchObject({ hourly: 600, amount: 900 }); // onaylı: korunur
    expect(await mine(asst)).toMatchObject({ hourly: 300, amount: 450 }); // bekleyen: güncellenir

    const earningId = (await mine(ins)).id;
    expect(await status(call("earnings.adjust", { earningId, minutes: 60, reason: "" }, admin))).toBe(422);
    await call("earnings.adjust", { earningId, minutes: 60, reason: "Ders erken bitti" }, admin);
    expect(await mine(ins)).toMatchObject({ amount: 600, adjustments: [{ oldMinutes: 90, newMinutes: 60, oldAmount: 900, newAmount: 600, reason: "Ders erken bitti" }] });
    const log = await db.select().from(t.auditLogs).where(and(eq(t.auditLogs.action, "earnings.adjust"), eq(t.auditLogs.eventId, e.id)));
    expect(log[0]!.data).toMatchObject({ oldMinutes: 90, newMinutes: 60 });

    expect((await listEarnings(db, { userId: asst.id })).every((r) => r.userId === asst.id)).toBe(true);
    for (const cmd of ["earnings.approve", "earnings.adjust"]) expect(await status(call(cmd, { earningId, minutes: 1, reason: "yetkisiz" }, asst))).toBe(403);
    await call("earnings.pay", { earningId, paidOn: "2026-05-01", paymentNote: "Havale" }, admin);
    expect(await status(call("earnings.adjust", { earningId, minutes: 30, reason: "Ödeme sonrası" }, admin))).toBe(409);
  });
});

describe("Kabul testleri 19–24", () => {
  it("19 zararlı ve izinsiz dosyalar reddedilir", async () => {
    const e = await event(admin), a = { eventId: e.id };
    const { who } = await apply(e.id);
    const base = { ...a, fullName: "Deneme Öğrenci", studentNo: "202012345", phone: "05551112233", departmentId: (await db.select().from(t.departments))[0]!.id, grade: 2, gpa: "3", category: "programmer", consent: "on" };
    const send = (f: File) => status(call("applications.submit", { ...base, transcript: f }, who));
    expect(await send(file("MZ\x90\0 exe", "transkript.pdf", "application/pdf"))).toBe(422);
    expect(await send(file("<script>alert(1)</script>", "a.pdf", "application/pdf"))).toBe(422);
    expect(await send(file(Buffer.concat([PDF, Buffer.from("<</S/JavaScript/JS(app.alert(1))>>")]), "b.pdf"))).toBe(422);
    expect(await send(file(Buffer.concat([PDF, Buffer.from("EICAR-STANDARD-ANTIVIRUS-TEST-FILE")]), "c.pdf"))).toBe(422);
    expect(await send(file(Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]), "d.pdf"))).toBe(422);
    expect(await send(file(PDF, "../../etc/passwd.pdf"))).toBe(200);
    const names = (await db.select().from(t.files)).map((f) => f.name + f.storageKey);
    expect(names.some((n) => n.includes("..") && n.includes("/etc"))).toBe(false);

    await expect(inspectZip(Buffer.from("PK\x03\x04bozuk"))).rejects.toMatchObject({ status: 422 });
    const evil = Buffer.from((await zip({ "aa/evil.html": "x" })).toString("latin1").replaceAll("aa/evil.html", "../evil.html"), "latin1");
    await expect(inspectZip(evil)).rejects.toMatchObject({ status: 422 });
    await expect(inspectZip(await zip({ "bomba.bin": Buffer.alloc(40 * 1024 * 1024) }))).rejects.toMatchObject({ status: 422 });
  });

  it("20 yeni etkinliğin teması eskiyi etkilemez; arşiv veritabanında da kilitlidir", async () => {
    const old = await event(admin, { jamStartsAt: hours(-20), jamEndsAt: hours(-10), resultsAt: hours(-1) }, "2025 Jam");
    const theme = { font: "onest", hero: "plain", sections: "[]", ground: "#102030", accent: "#ff8800", thread: "#ffffff" };
    await call("theme.update", { eventId: old.id, ...theme }, admin);
    await call("events.archive", { eventId: old.id }, admin);
    const { eventId } = await call("events.create", { name: "2026 Jam", year: 2026, copyFromId: old.id }, admin);
    await call("theme.update", { eventId, ...theme, ground: "#000000", accent: "#00ff00" }, admin);
    const [kept] = await db.select().from(t.eventThemes).where(eq(t.eventThemes.eventId, old.id));
    expect(kept).toMatchObject({ ground: "#102030", accent: "#ff8800", font: "onest" });
    expect(await status(call("theme.update", { eventId: old.id, ...theme }, admin))).toBe(409);
    await expect(db.update(t.eventThemes).set({ ground: "#ffffff" }).where(eq(t.eventThemes.eventId, old.id))).rejects.toThrow();
    await expect(db.delete(t.events).where(eq(t.events.id, old.id))).rejects.toThrow();
  });

  it("21 GitHub kesintisinde başvuru ve değerlendirme sürer", async () => {
    let mode: "down" | "up" = "down";
    const server = createServer((req, res) => {
      if (mode === "down") return void res.writeHead(503).end();
      res.setHeader("content-type", "application/json").end(req.url!.includes("/repos") ? JSON.stringify([{ name: "oyun", language: "C#", stargazers_count: 3, pushed_at: "2026-01-01", html_url: "https://github.com/x/oyun" }]) : JSON.stringify({ login: "x", public_repos: 1, followers: 2, created_at: "2020-01-01" }));
    }).listen(0);
    const { env } = await import("@/lib/env");
    void env.APP_ENV;
    const { fetchGithub } = await import("@/lib/github");
    const port = (server.address() as { port: number }).port;
    const realFetch = globalThis.fetch;
    globalThis.fetch = ((url: string, init?: RequestInit) => realFetch(String(url).replace("https://api.github.com", `http://localhost:${port}`), init)) as typeof fetch;
    try {
      const e = await event(admin);
      const { applicationId } = await apply(e.id, { answers: JSON.stringify({ github: "x" }) });
      await runJobs();
      const snap = async () => (await db.select().from(t.githubSnapshots).where(eq(t.githubSnapshots.applicationId, applicationId)))[0];
      expect(await snap()).toMatchObject({ status: "unavailable", data: null });
      expect(await status(call("applications.score", { applicationId, scores: "{}", note: "GitHub kapalı, sonra bakılacak" }, admin))).toBe(200);
      mode = "up";
      await call("applications.refreshGithub", { applicationId }, admin);
      await runJobs();
      expect((await snap())!.data!.repos[0]!.name).toBe("oyun");
      expect((await fetchGithub("x")).status).toBe("ok");
    } finally { globalThis.fetch = realFetch; server.close(); }
  });

  it("22 iptal edilen belge geçersizdir ve kendiliğinden yeniden verilmez", async () => {
    const { e, people } = await finished();
    await call("certificates.issue", { eventId: e.id }, admin);
    const mine = () => db.select().from(t.certificates).where(and(eq(t.certificates.eventId, e.id), eq(t.certificates.userId, people[0]!.id)));
    const [cert] = await mine();
    expect(cert!.number).toMatch(/^BAUN-2026-[2-9A-Z]{5}-[2-9A-Z]{5}$/);
    expect(await status(call("certificates.revoke", { certificateId: cert!.id, reason: "Yetkisiz deneme" }, people[0]!))).toBe(403);
    await call("certificates.revoke", { certificateId: cert!.id, reason: "İsim hatalı yazılmış" }, admin);
    await call("certificates.issue", { eventId: e.id }, admin);
    expect(await mine()).toHaveLength(1);
    expect((await mine())[0]!.revokedAt).not.toBeNull();
  });

  it("23 oyun bileti imzalı ve sürelidir (tarayıcı izolasyonu E2E'de sınanır)", () => {
    const id = "00000000-0000-4000-8000-000000000001", ticket = playUrl(id).split("/")[2]!;
    expect(verifyPlay(ticket)).toBe(id);
    expect(verifyPlay(ticket.replace("0001.", "0002."))).toBeNull();
    expect(verifyPlay(playUrl(id, -1).split("/")[2]!)).toBeNull();
  });

  it("24 eş zamanlı oylar tutarlı kalır; kendi takımına ve ikinci kez oy verilemez", async () => {
    const { e, games, people } = await finished();
    const voter = await user("Seçmen");
    const codes = await Promise.all(Array.from({ length: 8 }, (_, i) => status(call("votes.cast", { gameId: games[i % 2]!.id }, voter))));
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    const crowd = await Promise.all(Array.from({ length: 25 }, () => user("Kalabalık")));
    expect((await Promise.all(crowd.map((v) => status(call("votes.cast", { gameId: games[0]!.id }, v))))).every((c) => c === 200)).toBe(true);
    expect(await db.select().from(t.votes).where(eq(t.votes.eventId, e.id))).toHaveLength(26);
    expect(await status(call("votes.cast", { gameId: games[0]!.id }, people[0]!))).toBe(403);
    expect(await status(call("votes.cast", { gameId: games[0]!.id }, await user("Doğrulanmamış", { emailVerifiedAt: null })))).toBe(403);
  });

  it("sonuç: eksik jüri engeller; tamamlanınca sıralama, ödül ve ödül belgesi oluşur", async () => {
    const { e, games, scores, people } = await finished(false);
    const jurors = [await member(e.id, "jury"), await member(e.id, "jury")];
    const review = (j: SessionUser, i: number, s: number) => call("reviews.save", { gameId: games[i]!.id, scores: scores(s), feedback: "Ayrıntılı geri bildirim.", submit: true }, j);
    await review(jurors[0]!, 0, 6); await review(jurors[0]!, 1, 9); await review(jurors[1]!, 0, 7);
    expect(await status(call("results.finalize", { eventId: e.id }, admin))).toBe(409);
    await review(jurors[1]!, 1, 8);
    await call("results.finalize", { eventId: e.id }, admin);
    await db.update(t.events).set({ resultsAt: hours(-0.01) }).where(eq(t.events.id, e.id));
    await (await import("@/modules/system/tasks")).runSchedule();
    const [r] = await db.select().from(t.results).where(eq(t.results.eventId, e.id));
    expect(r!.announcedAt).not.toBeNull();
    expect(r!.ranking.map((x) => [x.gameId, x.score, x.rank])).toEqual([[games[1]!.id, 85, 1], [games[0]!.id, 65, 2]]);
    const [first] = await db.select().from(t.awards).where(and(eq(t.awards.eventId, e.id), eq(t.awards.name, "Birincilik ödülü")));
    expect(first!.winnerGameId).toBe(games[1]!.id);
    await call("certificates.issue", { eventId: e.id }, admin);
    const certs = await db.select().from(t.certificates).where(and(eq(t.certificates.eventId, e.id), eq(t.certificates.kind, "award"), eq(t.certificates.userId, people[1]!.id)));
    expect(certs[0]!.snapshot.body).toContain("Birincilik ödülü");
  });

  it("KVKK: hesap silinince kişisel veriler ve transkript temizlenir", async () => {
    const e = await event(admin);
    const { who, applicationId } = await apply(e.id);
    await call("profile.erase", { confirm: "SİL" }, who);
    const [app] = await db.select().from(t.applications).where(eq(t.applications.id, applicationId));
    expect(app).toMatchObject({ fullName: "Silinmiş kullanıcı", email: "", phone: "", transcriptFileId: null });
    expect(await db.select().from(t.sessions).where(eq(t.sessions.userId, who.id))).toHaveLength(0);
    expect(await rolesOf(db, who.id, e.id)).toEqual([]);
  });
});
