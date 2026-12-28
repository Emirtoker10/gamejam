import { describe, expect, it } from "vitest";
import { password, trDate } from "@/lib/input";
import { roleCan } from "@/lib/permissions";
import { detect } from "@/lib/storage";
import { githubLogin } from "@/lib/github";
import { isDemoAddress, slugify, toLocalInput } from "@/lib/format";
import { weightedScore, weightsValid } from "@/modules/applications/rules";
import { attendanceRate, qrToken, standing, verifyQr } from "@/modules/attendance/rules";
import { configSchema, defaultConfig } from "@/modules/events/config";
import { dateErrors, nextMilestone, phaseOf } from "@/modules/events/rules";
import { earningAmount, pickRate } from "@/modules/finance/rules";
import { rankGames } from "@/modules/jury/rules";
import { safeCell, toCsv } from "@/modules/reports/export";
import { makeSprite } from "@/modules/teams/sprite";
import { buildTeams } from "@/modules/teams/rules";

const crit = (id: string, weight: number) => ({ id, weight, minScore: 0, maxScore: 10 });

describe("e-posta alıcısı", () => {
  it("örnek hesap adresleri gerçek adreslerden ayrılır", () => {
    for (const a of ["juri@ilmek.test", "aday@ogr.ilmek.test", "x@y.INVALID", "a@localhost"]) expect(isDemoAddress(a)).toBe(true);
    for (const a of ["x@gmail.com", "x@ogr.balikesir.edu.tr", "test@test.com", "x@mytest"]) expect(isDemoAddress(a)).toBe(false);
  });
});

describe("puanlama", () => {
  it("ağırlık toplamı yalnızca 100 iken geçerli", () => {
    expect(weightsValid([crit("a", 60), crit("b", 40)])).toBe(true);
    for (const w of [[60, 39], [0, 100], []]) expect(weightsValid(w.map((x) => crit("x", x)))).toBe(false);
  });
  it("eksik ölçüt varken puan üretmez, farklı aralıkları ölçekler", () => {
    const c = [{ id: "a", weight: 50, minScore: 0, maxScore: 10 }, { id: "b", weight: 50, minScore: 1, maxScore: 5 }];
    expect(weightedScore(c, [{ criterionId: "a", score: 10 }])).toBeNull();
    expect(weightedScore(c, [{ criterionId: "a", score: 5 }, { criterionId: "b", score: 3 }])).toBe(50);
  });
  const game = (gameId: string, s: [number, number], votes = 0, submittedAt = 0) => ({ gameId, title: gameId, teamName: "", votes, submittedAt, reviews: [{ scores: [{ criterionId: "a", score: s[0] }, { criterionId: "b", score: s[1] }] }] });
  it("eşitlikte sırayla ağır ölçüt, oy, erken teslim; hiçbiri ayırmazsa sıra paylaşılır", () => {
    const c = [crit("a", 60), crit("b", 40)];
    expect(rankGames(c, [game("x", [4, 9]), game("y", [6, 6])], ["top_criterion"]).map((r) => r.gameId)).toEqual(["y", "x"]);
    expect(rankGames(c, [game("x", [5, 5], 1), game("y", [5, 5], 3)], ["top_criterion", "votes"])[0]!.gameId).toBe("y");
    expect(rankGames(c, [game("x", [5, 5], 0, 9), game("y", [5, 5], 0, 2)], ["earliest"])[0]!.gameId).toBe("y");
    expect(rankGames(c, [game("x", [5, 5]), game("y", [5, 5]), game("z", [1, 1])], []).map((r) => r.rank)).toEqual([1, 1, 3]);
  });
});

describe("takım kurma", () => {
  const people = [...Array.from({ length: 16 }, (_, i) => ({ userId: `p${i}`, category: "programmer" as const })), ...Array.from({ length: 8 }, (_, i) => ({ userId: `d${i}`, category: "designer" as const }))];
  const rules = { count: 8, programmers: 2, designers: 1 };
  it("ödevdeki örnek: 16 programcı + 8 tasarımcı → 8 takım (2+1), herkes tam bir takımda", () => {
    const teams = buildTeams(people, rules, "tohum");
    expect(teams).toHaveLength(8);
    for (const x of teams) expect(x.map((p) => p.category).sort()).toEqual(["designer", "programmer", "programmer"]);
    expect(new Set(teams.flat().map((p) => p.userId)).size).toBe(24);
  });
  it("aynı tohum girdinin sırasından bağımsız aynı sonucu verir, farklı tohum değiştirir", () => {
    expect(buildTeams([...people].reverse(), rules, "s1")).toEqual(buildTeams(people, rules, "s1"));
    expect(buildTeams(people, rules, "s2")).not.toEqual(buildTeams(people, rules, "s1"));
  });
  it("sayı tutmazsa hata verir", () => expect(() => buildTeams(people.slice(1), rules, "x")).toThrow(/programcı: gereken 16, mevcut 15/));
});

describe("yoklama", () => {
  const cfg = defaultConfig().attendance;
  it("geç katılım yarım sayılır, mazeret hesaptan düşer, kayıtsız oturum devamsızlıktır", () => {
    expect(attendanceRate(cfg, ["present", "late", "excused", null])).toBe(50);
    expect(attendanceRate({ ...cfg, excused: "present" }, ["present", "excused"])).toBe(100);
    expect(attendanceRate({ ...cfg, excused: "absent" }, ["present", "excused"])).toBe(50);
    expect(attendanceRate(cfg, [])).toBeNull();
  });
  it("eşikler", () => expect([null, 69.9, 70, 79, 80].map((r) => standing(cfg, r))).toEqual(["unknown", "failing", "warning", "warning", "ok"]));
  it("QR: güncel ve bir önceki dilim geçer, daha eskisi ve sahtesi geçmez", () => {
    const now = 1_800_000_000_000, id = "00000000-0000-4000-8000-000000000001", tok = qrToken(id, "s", 30, now);
    expect(verifyQr(tok, "s", 30, now)).toBe("ok");
    expect(verifyQr(tok, "s", 30, now + 30_000)).toBe("ok");
    expect(verifyQr(tok, "s", 30, now + 60_000)).toBe("expired");
    expect(verifyQr(tok, "başka", 30, now)).toBe("invalid");
    expect(verifyQr(tok.replace(/\.\d+\./, ".99999999."), "s", 30, now)).toBe("invalid");
  });
});

describe("ücret", () => {
  const r = (userId: string | null, trainingId: string | null, hourly: number) => ({ role: "instructor" as const, userId, trainingId, hourly });
  it("en özel tarife kazanır", () => {
    const rates = [r(null, null, 1), r("u", null, 2), r(null, "t", 3), r("u", "t", 4)];
    const who = { role: "instructor" as const, userId: "u", trainingId: "t" };
    expect([4, 3, 2, 1].map((n) => pickRate(rates.slice(0, n), who)!.hourly)).toEqual([4, 3, 2, 1]);
    expect(pickRate(rates, { ...who, role: "assistant" })).toBeNull();
  });
  it("kuruş hatası yok", () => { expect(earningAmount(333.33, 20)).toBe(111.11); expect(earningAmount(0.1, 60)).toBe(0.1); });
});

describe("etkinlik aşaması", () => {
  const d = (h: number) => new Date(1_800_000_000_000 + h * 3600_000);
  const e = { status: "published" as const, applyOpensAt: d(0), applyClosesAt: d(10), campStartsAt: d(20), campEndsAt: d(30), jamStartsAt: d(40), jamEndsAt: d(50), juryDueAt: d(60), resultsAt: d(70) };
  it("tarihten türetilir", () => {
    expect([-1, 5, 15, 25, 35, 45, 55, 75].map((h) => phaseOf(e, d(h)))).toEqual(["soon", "apply", "selection", "camp", "waiting", "jam", "jury", "results"]);
    expect(phaseOf({ ...e, status: "draft" }, d(5))).toBe("draft");
    expect(nextMilestone(e, d(45))!.label).toBe("Teslim kapanıyor");
  });
  it("ters tarih sırası yakalanır", () => expect(dateErrors({ ...e, jamStartsAt: d(5) })).toHaveProperty("jamStartsAt"));
});

describe("güvenlik yardımcıları", () => {
  it("yönetici bile jüri puanı giremez", () => {
    expect(roleCan([], true, "event.manage")).toBe(true);
    expect(roleCan([], true, "jury.score")).toBe(false);
    expect(roleCan(["organizer"], false, "jury.score")).toBe(false);
    expect(roleCan(["instructor"], false, "finance.manage")).toBe(false);
  });
  it("dosya türü içerikten belirlenir", () => {
    expect(detect(Buffer.from("%PDF-1.7"))?.ext).toBe("pdf");
    expect(detect(Buffer.from("MZ\x90"))).toBeNull();
    expect(detect(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });
  it("CSV formül enjeksiyonu etkisizleştirilir", () => {
    expect(safeCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(toCsv({ title: "", columns: ["a"], rows: [['x;"y"'], [1.5]] })).toBe('\uFEFFa\r\n"x;""y"""\r\n1,5');
  });
  it("zayıf parola reddedilir", () => {
    for (const p of ["kısa1", "aaaaaaaaaaaa", "Parola12345", "sadeceharfler"]) expect(password.safeParse(p).success, p).toBe(false);
    expect(password.safeParse("Kilim-Dokur-42").success).toBe(true);
  });
  it("GitHub adı ayrıştırma", () => {
    expect(["torvalds", "https://github.com/torvalds/", "@a-b"].map(githubLogin)).toEqual(["torvalds", "torvalds", "a-b"]);
    for (const bad of ["https://evil.com/x", "../users", ""]) expect(githubLogin(bad)).toBeNull();
  });
});

describe("biçim ve yapılandırma", () => {
  it("Türkiye saati gidiş-dönüş", () => expect(toLocalInput(trDate("2026-05-01T09:30"))).toBe("2026-05-01T09:30"));
  it("slug", () => expect(slugify("Şu Çılgın İğde Oyunu!")).toBe("su-cilgin-igde-oyunu"));
  it("varsayılan yapılandırma geçerli, bozuk değer reddedilir", () => {
    expect(defaultConfig().creative.fields.map((f) => [f.type, f.count])).toEqual([["word", 2], ["color", 2], ["sentence", 1]]);
    expect(configSchema.safeParse({ attendance: { minRate: 140 } }).success).toBe(false);
  });
  it("karakter deterministik, simetrik ve takım renklerini kullanır", () => {
    const m = makeSprite("a", ["#ff0000", "#00ff00"]);
    expect(makeSprite("a", ["#ff0000", "#00ff00"])).toEqual(m);
    expect(makeSprite("b", ["#ff0000", "#00ff00"]).cells).not.toEqual(m.cells);
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) expect(m.cells[y * m.size + x]).toBe(m.cells[y * m.size + (m.size - 1 - x)]);
    expect(m.palette).toEqual(["#12383d", "#ff0000", "#00ff00"]);
  });
});
