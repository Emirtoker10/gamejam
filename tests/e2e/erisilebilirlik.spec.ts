import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { archived, as, jam, open } from "./yardimci";

const run = (name: string, role: Parameters<typeof as>[0] | null, paths: () => Promise<string[]>) => { for (const scheme of ["light", "dark"] as const) test(`axe WCAG 2 AA: ${name} (${scheme === "light" ? "açık" : "koyu"})`, async ({ browser }) => {
  test.setTimeout(60_000); const c = await browser.newContext({ ...(role ? as(role) : {}), colorScheme: scheme, reducedMotion: "reduce" }), found: string[] = [];
  for (const path of await paths()) { const p = await c.newPage(); await p.goto(path); const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze(); for (const v of r.violations) found.push(`${path} ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(" ")} ${(n.any[0]?.message ?? "").slice(0, 160)}`).join(" | ")}`); await p.close(); }
  expect(found).toEqual([]);
}); };
run("genel sayfalar", null, async () => { const [a, o] = await Promise.all([archived(), open()]); return ["/", "/oyunlar", "/arsiv", "/giris", "/kvkk", `/etkinlik/${a.slug}`, `/etkinlik/${o.slug}`]; });
run("katılımcı", "katilimci", async () => { const e = await jam(); return ["/panel", "/panel/profil", ...["", "/takim", "/oyun", "/yoklama", "/medya", "/egitimler"].map((x) => `/panel/${e.slug}${x}`)]; });
run("yönetim", "organizator", async () => { const e = await jam(); return ["", "/ayarlar", "/tema", "/basvurular", "/ucretler", "/takimlar", "/yarisma", "/juri", "/butce", "/raporlar"].map((x) => `/yonetim/${e.slug}${x}`); });

test("klavye: içeriğe geç bağlantısı, görünür odak, tema düğmesi kalıcı", async ({ page }) => {
  await page.goto("/"); await page.keyboard.press("Tab"); await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeFocused(); await page.keyboard.press("Tab");
  expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe("none");
  const was = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); await page.locator(".iconbtn").first().press("Enter"); await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(was);
  const now = await page.evaluate(() => getComputedStyle(document.body).backgroundColor); await page.reload(); expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(now);
});
