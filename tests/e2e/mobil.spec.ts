import { expect, test } from "@playwright/test";
import { archived, as, jam, open } from "./yardimci";

const fits = (name: string, role: Parameters<typeof as>[0] | null, paths: () => Promise<string[]>) => test(`telefonda yatay taşma yok: ${name}`, async ({ browser }) => {
  test.setTimeout(60_000); const c = await browser.newContext({ ...(role ? as(role) : {}), viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }), p = await c.newPage(), bad: string[] = [];
  for (const path of await paths()) { await p.goto(path); const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) bad.push(`${path}: ${over}px`); }
  expect(bad).toEqual([]);
});
fits("genel", null, async () => { const [a, o] = await Promise.all([archived(), open()]); return ["/", "/oyunlar", "/arsiv", "/giris", "/kvkk", `/etkinlik/${a.slug}`, `/etkinlik/${o.slug}`, `/etkinlik/${a.slug}/oyun/kurtagzi`]; });
fits("panel", "katilimci", async () => { const e = await jam(); return ["/panel", "/panel/profil", "/panel/hakedis", "/panel/belgeler", ...["", "/takim", "/oyun", "/yoklama", "/medya", "/egitimler", "/egitimler?gorunum=takvim", "/girdiler", "/duyurular"].map((x) => `/panel/${e.slug}${x}`)]; });
fits("yönetim", "organizator", async () => { const e = await jam(); return ["", "/ayarlar", "/kurallar", "/tema", "/form", "/ekip", "/icerik", "/basvurular", "/egitimler", "/yoklama", "/ucretler", "/takimlar", "/yarisma", "/juri", "/belgeler", "/butce", "/organizasyon", "/medya", "/duyurular", "/epostalar", "/raporlar", "/kayitlar"].map((x) => `/yonetim/${e.slug}${x}`); });
