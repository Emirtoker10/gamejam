import { expect, test } from "@playwright/test";
import { archived, as, jam, sql } from "./yardimci";

test("yönetici önceki yıldan etkinlik kopyalar, temasını değiştirir; eski yıl aynı kalır, taslak yayına girer", async ({ browser }) => {
  const old = await archived(), before = await sql("select * from event_themes where event_id = $1", [old.id]), c = await browser.newContext(as("yonetici")), p = await c.newPage();
  await p.goto("/yonetim"); await p.getByLabel("Ad", { exact: false }).first().fill("Kurtağzı Game Jam"); await p.getByLabel("Yıl").fill("2029"); await p.getByLabel("Ayarları kopyala").selectOption(old.id); await p.getByRole("button", { name: "Taslak oluştur" }).click();
  await expect(p).toHaveURL(/kurtagzi-game-jam-2029\/ayarlar/); await expect(p.getByLabel("Programcı")).toHaveValue("12");
  await p.goto("/yonetim/kurtagzi-game-jam-2029/tema"); await p.getByLabel("Zemin").fill("#102030"); await p.getByRole("button", { name: /Temayı kaydet|Kaydet/ }).first().click(); await expect(p.getByText(/kaydedildi/i).first()).toBeVisible();
  const [mine] = await sql("select t.ground, (select count(*) from awards a where a.event_id = e.id) as awards from event_themes t join events e on e.id = t.event_id where e.slug = 'kurtagzi-game-jam-2029'"); expect(mine).toEqual({ ground: "#102030", awards: "4" });
  expect(await sql("select * from event_themes where event_id = $1", [old.id])).toEqual(before);
});
test("raporlar üç biçimde iner, içerikleri doğru türdedir", async ({ browser }) => {
  const e = await jam(), c = await browser.newContext(as("organizator"));
  for (const report of ["basvurular", "hakedisler", "yoklama", "egitimler", "sonuclar", "butce"]) for (const [format, head] of [["xlsx", "PK"], ["csv", "\uFEFF"], ["pdf", "%PDF"]] as const) { const r = await c.request.get(`/api/export/${e.id}/${report}?format=${format}`); expect(r.status(), `${report}.${format}`).toBe(200); expect((await r.body()).toString("utf8").startsWith(head), `${report}.${format}`).toBe(true); }
});
test("organizatör duyuru yayınlar; katılımcıya bildirim düşer", async ({ browser }) => {
  const e = await jam(), c = await browser.newContext(as("organizator")), p = await c.newPage(); await p.goto(`/yonetim/${e.slug}/duyurular`);
  await p.getByLabel("Başlık").first().fill("Çay saati"); await p.getByLabel("Metin").first().fill("Fuayede çay var."); await p.getByRole("button", { name: "Duyuruyu kaydet" }).first().click();
  await expect(p.getByText("Çay saati").first()).toBeVisible(); const k = await browser.newContext(as("katilimci")), q = await k.newPage(); await q.goto("/panel/bildirimler"); await expect(q.getByText("Çay saati").first()).toBeVisible();
});
