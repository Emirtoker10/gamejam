import { expect, test } from "@playwright/test";
import { api, archived, as, jam, open, sql } from "./yardimci";

test("güvenlik başlıkları her sayfada; CSP satır içi betiğe nonce ister", async ({ request }) => {
  for (const path of ["/", "/giris", "/arsiv"]) { const r = await request.get(path), h = r.headers(), csp = h["content-security-policy"]!; expect(csp).toContain("frame-ancestors 'none'"); expect(csp).toMatch(/script-src[^;]*'nonce-/); expect(/script-src[^;]*/.exec(csp)![0]).not.toContain("unsafe-inline"); expect(h["x-content-type-options"]).toBe("nosniff"); expect(h["x-frame-options"]).toBe("DENY"); expect(h["x-powered-by"]).toBeUndefined(); }
});
test("CSRF: başka kökenden gelen ve kökeni belirsiz istek reddedilir", async ({ browser }) => {
  const c = await browser.newContext(as("organizator")), e = await jam(), body = { eventId: e.id, question: "x?", answer: "y" };
  expect((await api(c.request, "faq.save", body, "https://kotu.example")).status()).toBe(403); expect((await c.request.post("/api/v1/faq/save", { data: body })).status()).toBe(403);
});
test("yetkisiz sayfa ve dosya erişimi kapalı; taslak etkinlik adıyla sızmaz", async ({ browser, request }) => {
  const e = await jam(), [file] = await sql("select transcript_file_id as id from applications where transcript_file_id is not null limit 1");
  expect((await request.get(`/api/files/${file!.id}`)).status()).toBeGreaterThanOrEqual(401); expect((await request.get(`/api/export/${e.id}/basvurular?format=csv`)).status()).toBe(401);
  for (const role of ["katilimci", "egitmen", "juri", "aday"] as const) { const c = await browser.newContext(as(role)); expect((await c.request.get(`/api/export/${e.id}/basvurular?format=csv`)).status(), role).toBe(403);
    const p = await c.newPage(); for (const path of [`/yonetim/${e.slug}/basvurular`, "/boyle-bir-sayfa-yok", "/etkinlik/yok-boyle"]) { expect((await p.goto(path))!.status(), path).toBe(404); await expect(p.getByText("Yanlış patika"), `${role} ${path}`).toBeVisible(); await expect(p.locator("header.topbar")).toHaveCount(1); } await p.goto("/yonetim/kullanicilar"); await expect(p).toHaveURL(/\/panel$/); await c.close(); }
  const a = await browser.newContext(as("yonetici")), made = await (await api(a.request, "events.create", { name: "Gizli Taslak", year: 2031, copyFromId: null })).json(); expect(made.eventId).toBeTruthy();
  const [d] = await sql("select slug from events where id = $1", [made.eventId]); const r = await request.get(`/etkinlik/${d!.slug}`); expect(await r.text()).not.toContain("Gizli Taslak");
});
test("SQL enjeksiyonu, dizin geçişi ve bozuk kimlikler hata sızdırmaz", async ({ browser, request }) => {
  const c = await browser.newContext(as("organizator")), e = await open(), r = await c.request.get(`/yonetim/${e.slug}/basvurular?q=${encodeURIComponent("' OR 1=1; drop table users;--")}&sinif=1'&sayfa=-5`); expect(r.status()).toBe(200); expect(await r.text()).not.toMatch(/syntax error|Failed query/); expect((await sql("select count(*) as n from users"))[0]!.n).not.toBe("0");
  for (const path of ["/play/x/..%2f..%2f..%2f.env", "/api/files/..%2f..%2f.env", "/api/files/abc", "/api/versions/1", "/api/certificates/yok"]) { const x = await request.get(path); expect(x.status(), path).toBeGreaterThanOrEqual(400); expect(x.status(), path).toBeLessThan(500); expect(await x.text()).not.toContain("APP_SECRET"); }
  const bad = await request.post("/api/v1/auth/login", { data: "{", headers: { origin: "http://localhost:3100", "content-type": "application/json" } }); expect(bad.status()).toBe(400);
});
test("açık yönlendirme kapalı", async ({ browser }) => {
  const { ACCOUNTS, PASSWORD } = await import("./yardimci"), c = await browser.newContext(); for (const next of ["https://kotu.example", "//kotu.example", "/\\kotu.example", "javascript:alert(1)"]) { const r = await api(c.request, "auth.login", { email: ACCOUNTS.egitmen, password: PASSWORD, next }), j = await r.json(); expect(r.status() === 422 || j.redirect === "/panel", `${next} → ${j.redirect}`).toBe(true); }
});
test("arşiv API'den değiştirilemez; görünümü ve belgesi korunur", async ({ browser, request }) => {
  const e = await archived(), c = await browser.newContext(as("organizator")); expect((await api(c.request, "faq.save", { eventId: e.id, question: "Değişir mi?", answer: "Hayır" })).status()).toBe(409);
  const [cert] = await sql("select number from certificates where event_id = $1 limit 1", [e.id]), page = await c.newPage(); await page.goto(`/belge/${cert!.number}`); await expect(page.getByText(/geçerli/i).first()).toBeVisible();
  expect((await request.get(`/api/certificates/${cert!.number}`)).status()).toBeLessThan(500);
});
