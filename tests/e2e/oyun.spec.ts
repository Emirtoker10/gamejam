import { expect, test } from "@playwright/test";
import { api, archived, as, jam, sql, zip } from "./yardimci";

test("Alt Üst arşivlenmiş etkinlikten oynanır ve ilk bölüm klavyeyle biter", async ({ page }) => {
  const e = await archived(), errors: string[] = []; page.on("pageerror", (x) => errors.push(x.message));
  await page.goto("/oyunlar"); await page.getByRole("link", { name: /^Alt Üst/ }).click(); await expect(page).toHaveURL(new RegExp(e.slug));
  await page.getByRole("button", { name: "Tarayıcıda oyna" }).click();
  const game = page.frameLocator("iframe.player"); await expect(game.locator("canvas").first()).toBeVisible();
  const frame = page.frames().find((f) => f.url().includes("/play/"))!;
  await frame.waitForFunction(() => "ALT_UST_LEVELS" in window && "AltUst" in window && document.readyState === "complete"); // betikler tuvalden sonra iner
  const { count, moves } = await frame.evaluate(() => { const w = window as unknown as { AltUst: { parse: (l: unknown) => unknown; solve: (b: unknown, cap: number) => { found: { moves: [string, boolean][] }[] } }; ALT_UST_LEVELS: unknown[] }; return { count: w.ALT_UST_LEVELS.length, moves: w.AltUst.solve(w.AltUst.parse(w.ALT_UST_LEVELS[0]), 1).found[0]!.moves }; });
  await game.locator("#board").click({ position: { x: 2, y: 2 }, trial: true }); await game.locator("#board").focus();
  for (const [dir, tie] of moves) { if (tie) await page.keyboard.press("Space"); await page.keyboard.press(`Arrow${dir[0]!.toUpperCase()}${dir.slice(1)}`); }
  await expect(game.locator("#dialog")).toBeVisible(); await expect(game.locator("#motif")).toBeVisible(); // kazanınca yol, motife dönüşür
  expect(count).toBe(14); expect(await frame.evaluate(() => origin)).toBe("null"); expect(errors).toEqual([]);
});

test("23 kötü niyetli oyun çerezi, depolamayı, üst sayfayı ve API'yi okuyamaz", async ({ browser }) => {
  const e = await jam(), member = await browser.newContext(as("katilimci")), org = await browser.newContext(as("organizator"));
  const [team] = await sql("select m.team_id as id, g.id as game, g.slug from team_members m join users u on u.id = m.user_id join games g on g.team_id = m.team_id where m.event_id = $1 and u.email = 'katilimci@ogr.ilmek.test'", [e.id]);
  const evil = `<!doctype html><title>x</title><p id=o>bekliyor</p><script>(async()=>{const r={};const t=async(k,f)=>{try{const v=await f();r[k]="ERİŞTİ:"+String(v).slice(0,40)}catch(x){r[k]="engel"}};
    await t("cookie",()=>document.cookie);await t("storage",()=>localStorage.length);await t("parent",()=>parent.document.title);await t("top",()=>{top.location.href="about:blank";return "gitti"});
    await t("api",async()=>(await fetch("${"http://localhost:3100"}/api/v1/auth/logout",{method:"POST",credentials:"include"})).status);await t("dis",async()=>(await fetch("https://example.org/")).status);
    await t("popup",()=>{const w=open("/panel");if(!w)throw 1;return "açtı"});document.getElementById("o").textContent=JSON.stringify(r)})()</script>`;
  const up = await member.request.post("/api/v1/games/submitVersion", { headers: { origin: "http://localhost:3100" }, multipart: { teamId: team!.id!, notes: "yalıtım", downloadUrl: "", file: { name: "o.zip", mimeType: "application/zip", buffer: await zip({ "index.html": evil }) } } });
  expect(up.status(), await up.text()).toBe(200);
  const { versionId } = await up.json(); expect((await api(member.request, "games.finalize", { versionId })).status()).toBe(200);
  expect((await api(org.request, "games.publish", { gameId: team!.game, publish: "1" })).status()).toBe(200);
  await expect.poll(async () => (await sql("select play_key as k from game_versions where id = $1", [versionId]))[0]!.k, { timeout: 15_000 }).toBeTruthy();
  const p = await member.newPage(); await p.goto(`/etkinlik/${e.slug}/oyun/${team!.slug}`); await p.getByRole("button", { name: "Tarayıcıda oyna" }).click();
  const out = p.frameLocator("iframe.player").locator("#o"); await expect(out).toContainText("popup", { timeout: 10_000 });
  expect(JSON.parse((await out.textContent())!)).toEqual({ cookie: "engel", storage: "engel", parent: "engel", top: "engel", api: "engel", dis: "engel", popup: "engel" });
  await expect(p).toHaveURL(/oyun/); await p.goto("/panel"); await expect(p.getByRole("heading", { name: /Merhaba/ })).toBeVisible(); // oturum duruyor
  // Oyun adresi doğrudan sekmede açılsa da yanıt başlığı aynı yalıtımı uygular.
  await p.goto(`/etkinlik/${e.slug}/oyun/${team!.slug}`); await p.getByRole("button", { name: "Tarayıcıda oyna" }).click(); const src = await p.locator("iframe.player").getAttribute("src"); const direct = await member.request.get(src!), csp = direct.headers()["content-security-policy"]!;
  expect(csp).toContain("sandbox allow-scripts"); expect(csp).not.toContain("allow-same-origin"); expect(/connect-src [^;]*/.exec(csp)![0]).toContain("/play/");
});

test("takım görev ekler ve ilerletir; canlı duvar açılır", async ({ browser }) => {
  const e = await jam(), c = await browser.newContext(as("katilimci")), p = await c.newPage(); await p.goto(`/panel/${e.slug}/takim`);
  await p.getByLabel("Yeni görev").fill("Bitiş ekranı"); await p.getByRole("button", { name: "Görev ekle" }).click();
  await expect(p.getByText("Bitiş ekranı")).toBeVisible();
  const [task] = await sql("select id from team_tasks where title = 'Bitiş ekranı'"); expect((await api(c.request, "tasks.setStatus", { taskId: task!.id, status: "done" })).status()).toBe(200); expect((await sql("select status from team_tasks where id = $1", [task!.id]))[0]!.status).toBe("done");
  await p.goto(`/duvar/${e.slug}`); await expect(p.locator("figure").first()).toBeVisible();
});
