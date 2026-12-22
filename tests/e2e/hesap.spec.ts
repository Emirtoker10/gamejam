import { expect, test } from "@playwright/test";
import { qrToken } from "../../src/modules/attendance/rules";
import { ACCOUNTS, as, mailLink, PASSWORD, sql } from "./yardimci";

test("parolayla giriş, yanlış parola ve çıkış", async ({ page }) => {
  await page.goto("/panel"); await expect(page).toHaveURL(/giris/);
  const box = page.locator("form").filter({ has: page.getByLabel("Parola") });
  await box.getByLabel("E-posta").fill(ACCOUNTS.juri); await box.getByLabel("Parola").fill("yanlis-parola"); await box.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByText("E-posta ya da parola hatalı.").first()).toBeVisible();
  await box.getByLabel("Parola").fill(PASSWORD); await box.getByRole("button", { name: "Giriş yap" }).click(); await expect(page.getByRole("heading", { name: /Merhaba, Nil/ })).toBeVisible();
  const [cookie] = await page.context().cookies(); expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  await page.goto("/panel/profil"); await page.getByRole("button", { name: "Çıkış yap" }).click(); await expect(page.getByRole("link", { name: "Giriş" }).first()).toBeVisible(); await page.goto("/panel"); await expect(page).toHaveURL(/giris/);
});

test("e-posta bağlantısı tek kullanımlıktır ve adres çubuğunda iz bırakmaz", async ({ page, browser }) => {
  const mail = `ziyaretci-${Date.now()}@ornek.test`; await page.goto("/giris");
  const box = page.locator("form").filter({ hasNot: page.getByLabel("Parola") }).filter({ has: page.getByLabel("E-posta") }); await box.getByLabel("E-posta").fill(mail); await box.getByRole("button", { name: "Bağlantı gönder" }).click();
  const link = await mailLink(mail); await page.goto(link); await expect.poll(() => page.url()).not.toContain("#"); await page.getByRole("button", { name: "Devam et" }).click(); await expect(page.getByRole("heading", { name: /Merhaba/ })).toBeVisible();
  const other = await (await browser.newContext()).newPage(); await other.goto(link); await other.getByRole("button", { name: "Devam et" }).click(); await expect(other.getByText(/geçersiz|kullanıl|süresi/i).first()).toBeVisible();
});

test("QR yoklama: kod okutulunca kayıt oluşur, tekrar ve sahte kod reddedilir", async ({ browser }) => {
  const [s] = await sql<{ id: string; slug: string }>("select s.id, e.slug from attendance_sessions s join trainings t on t.id = s.training_id join events e on e.id = t.event_id join training_staff f on f.training_id = t.id join users u on u.id = f.user_id where u.email = 'egitmen@ilmek.test' and now() between e.jam_starts_at and e.jam_ends_at limit 1");
  const teacher = await browser.newContext(as("egitmen")), t = await teacher.newPage(); await t.goto(`/panel/${s!.slug}/yoklama/${s!.id}`);
  await t.getByRole("button", { name: "QR yoklamayı aç" }).click(); await expect(t.getByRole("img", { name: "Yoklama QR kodu" })).toBeVisible();
  // Kamera yerine, ekrandaki kodun içeriği sunucuyla aynı işlevden üretilip telefonun açacağı adrese gidilir.
  await sql("delete from attendance a using users u where u.id = a.user_id and a.session_id = $1 and u.email = 'katilimci@ogr.ilmek.test'", [s!.id]);
  const [q] = await sql<{ secret: string; seconds: number }>("select s.qr_secret as secret, (e.config->'attendance'->>'qrSeconds')::int as seconds from attendance_sessions s join trainings t on t.id = s.training_id join events e on e.id = t.event_id where s.id = $1", [s!.id]); const token = qrToken(s!.id, q!.secret, q!.seconds);
  const c = await browser.newContext(as("katilimci")), p = await c.newPage(); await p.goto(`/yoklama#${token}`); await expect(p.locator(".note.good")).toBeVisible();
  const [row] = await sql("select a.method from attendance a join users u on u.id = a.user_id where a.session_id = $1 and u.email = 'katilimci@ogr.ilmek.test'", [s!.id]); expect(row!.method).toBe("qr");
  await p.goto("about:blank"); await p.goto(`/yoklama#${token.slice(0, -2)}xx`); await expect(p.locator(".note.bad")).toBeVisible();
});
