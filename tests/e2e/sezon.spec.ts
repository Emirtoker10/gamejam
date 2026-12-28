import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, api, as, PDF, sql } from "./yardimci";

/** Bir etkinliğin bütün ömrü, gerçek ekranlardaki gerçek düğmelerle. Yalnızca takvim SQL ile ilerletilir. */
async function press(p: Page, command: string, fields: Record<string, string | boolean> = {}, within = "body") {
  const closed = p.locator(`details:not([open]):has(form[action="/api/v1/${command.replace(".", "/")}"]) > summary`).first(); if (await closed.count()) await closed.click();
  const form = p.locator(within).locator(`form[action="/api/v1/${command.replace(".", "/")}"]:visible`).first();
  await expect(form, `${command} düğmesi ekranda olmalı`).toBeVisible(); await expect(form).toHaveAttribute("data-ready", "true");
  for (const [name, value] of Object.entries(fields)) {
    const el = form.locator(`[name="${name}"]`).first();
    if (typeof value === "boolean") await el.setChecked(value); else if (await el.evaluate((n) => n.tagName === "SELECT")) await el.selectOption(value); else await el.fill(value);
  }
  const reply = p.waitForResponse((r) => r.url().endsWith(`/api/v1/${command.replace(".", "/")}`));
  await form.locator("button:not([type=button])").first().click();
  const ok = form.locator("xpath=following-sibling::dialog[@open]//button[1]"); if (await ok.isVisible({ timeout: 300 }).catch(() => false)) await ok.click();
  const r = await reply; expect(r.status(), `${command}: ${await r.text()}`).toBe(200); await p.waitForTimeout(150);
}

test("bir sezon baştan sona yalnızca ekranlardan yürür", async ({ browser }) => {
  test.setTimeout(110_000);
  const page = async (role: keyof typeof ACCOUNTS) => (await browser.newContext(as(role))).newPage();
  const [adm, org, ins, jur, kat, ad] = [await page("yonetici"), await page("organizator"), await page("egitmen"), await page("juri"), await page("katilimci"), await page("aday")];
  const slug = "sezon-denemesi-2031", y = `/yonetim/${slug}`, k = `/panel/${slug}`;
  const shift = (set: string) => sql(`update events set ${set} where slug = $1`, [slug]);

  await test.step("etkinlik açma, kurallar, ekip, yayın", async () => {
    await adm.goto("/yonetim"); await press(adm, "events.create", { name: "Sezon Denemesi", year: "2031" }); await expect(adm).toHaveURL(new RegExp(slug));
    await shift("apply_opens_at = now() - interval '1 day', apply_closes_at = now() + interval '1 day', confirm_by = now() + interval '3 days', camp_starts_at = now() + interval '4 days', camp_ends_at = now() + interval '6 days', inputs_due_at = now() + interval '6 days', jam_starts_at = now() + interval '8 days', jam_ends_at = now() + interval '10 days', jury_due_at = now() + interval '12 days', voting_opens_at = now() + interval '10 days', voting_closes_at = now() + interval '12 days', results_at = now() + interval '13 days', quota_programmer = 5, quota_designer = 5");
    for (const [role, who] of [["organizer", "organizator"], ["instructor", "egitmen"], ["jury", "juri"]] as const) { await adm.goto(`${y}/ekip`); await press(adm, "members.add", { email: ACCOUNTS[who], name: "Ekip Kişisi", role }); }
    await adm.goto(`${y}/kurallar`); await press(adm, "events.updateConfig", { "config.teams.count": "1", "config.teams.programmers": "1", "config.teams.designers": "1", "config.jury.minReviews": "1" }, "main");
    await adm.goto(y); await press(adm, "events.setStatus");
    expect((await sql("select status, config->'teams' as teams, config->'jury'->>'minReviews' as min from events where slug = $1", [slug]))[0]).toEqual({ status: "published", teams: { count: 1, programmers: 1, designers: 1 }, min: "1" });
  });
  const [e] = await sql("select id from events where slug = $1", [slug]);

  await test.step("başvuru, puanlama, kabul, katılım onayı", async () => {
    const [dep] = await sql("select id from departments where is_active limit 1");
    for (const [p, no, category] of [[ad, "209912345", "programmer"], [kat, "209912346", "designer"]] as const) {
      const r = await p.request.post("/api/v1/applications/submit", { headers: { origin: "http://localhost:3100" }, multipart: { eventId: e!.id!, fullName: "Sezon Adayı", studentNo: no, phone: "0555 000 00 00", departmentId: dep!.id!, grade: "3", gpa: "3.10", category, transcript: PDF, consent: "on", answers: "{}" } }); expect(r.status(), await r.text()).toBe(200);
    }
    for (const a of await sql("select id from applications where event_id = $1", [e!.id])) {
      await org.goto(`${y}/basvurular/${a.id}`); await press(org, "applications.verifyStudent", {});
      const scores = org.locator('form[action="/api/v1/applications/score"]'); for (const s of await scores.locator("input[type=number], input[type=range], select").all()) await s.fill(await s.getAttribute("max") ?? "10");
      await press(org, "applications.score", { note: "Hazır" }); await org.reload(); await press(org, "applications.decide", { status: "accepted", reason: "Güçlü aday" });
    }
    for (const p of [ad, kat]) { await p.goto(`/basvuru/${slug}`); await press(p, "invitations.respond"); }
    expect(await sql("select category from event_members where event_id = $1 and role = 'participant' and is_active order by 1", [e!.id])).toHaveLength(2);
  });

  await test.step("yaratıcı girdiler", async () => {
    for (const p of [ad, kat]) {
      await p.goto(`${k}/girdiler`); const f = p.locator('form[action="/api/v1/inputs/save"]');
      for (const [i, el] of (await f.locator("input:not([type=hidden]):not([type=color]), textarea").all()).entries()) if (!(await el.inputValue()).startsWith("#")) await el.fill(`söz ${i}`);
      await press(p, "inputs.save");
    }
    expect(await sql("select 1 from creative_inputs where event_id = $1", [e!.id])).toHaveLength(2);
  });

  await test.step("eğitim, yoklama, süre onayı ve hakediş", async () => {
    await org.goto(`${y}/egitimler`); await press(org, "trainings.save", { title: "Sezon eğitimi", location: "Lab 1", startsAt: "2031-01-05T10:00", plannedMinutes: "120" });
    const [tr] = await sql("select id from trainings where event_id = $1", [e!.id]), [u] = await sql("select id from users where email = $1", [ACCOUNTS.egitmen]);
    if (!(await sql("select 1 from training_staff where training_id = $1", [tr!.id])).length) await sql("insert into training_staff (training_id, user_id, role) values ($1, $2, 'instructor')", [tr!.id, u!.id]);
    await sql("update trainings set starts_at = now() - interval '3 hours' where id = $1", [tr!.id]); await sql("update attendance_sessions set starts_at = now() - interval '3 hours' where training_id = $1", [tr!.id]);
    await org.goto(`${y}/ucretler`); await press(org, "fees.saveRate", { role: "instructor", hourly: "600" });
    const [ses] = await sql("select id from attendance_sessions where training_id = $1", [tr!.id]);
    await ins.goto(`${k}/yoklama/${ses!.id}`); await press(ins, "attendance.markRest");
    await ins.goto(`${k}/egitimler/${tr!.id}`); await press(ins, "trainings.reportActual", { minutes: "90" });
    await org.goto(`${y}/ucretler`); await press(org, "trainings.approveActual"); await org.reload(); await press(org, "earnings.approve"); await org.goto(`${y}/ucretler`); await press(org, "earnings.pay", { paidOn: "2031-02-01" });
    await ins.goto("/panel/hakedis"); await expect(ins.getByText(/900,00/).first()).toBeVisible();
  });

  await test.step("takım kurma ve oyun teslimi", async () => {
    await org.goto(`${y}/takimlar`); await press(org, "teams.preview"); await org.reload(); await press(org, "teams.apply");
    await shift("camp_starts_at = now() - interval '9 days', camp_ends_at = now() - interval '3 days', inputs_due_at = now() - interval '3 days', apply_opens_at = now() - interval '20 days', apply_closes_at = now() - interval '15 days', confirm_by = now() - interval '12 days', jam_starts_at = now() - interval '1 hour', jam_ends_at = now() + interval '1 hour'");
    await ad.goto(`${k}/oyun`); await press(ad, "games.save", { title: "Sezon Oyunu", description: "Kısa bir deneme" }); await ad.reload(); await press(ad, "games.submitVersion", { downloadUrl: "https://example.com/oyun.zip" });
  });

  await test.step("yayın, jüri, halk oyu, sonuç", async () => {
    await shift("jam_ends_at = now() - interval '1 minute', jury_due_at = now() + interval '1 hour', voting_opens_at = now() - interval '1 minute', voting_closes_at = now() + interval '1 hour', results_at = now() + interval '2 hours'");
    await org.goto(`${y}/yarisma`); await press(org, "games.publish"); const [g] = await sql("select id, slug from games where event_id = $1", [e!.id]);
    await jur.goto(`${k}/juri/${g!.id}`); const f = jur.locator('form[action="/api/v1/reviews/save"]'); for (const s of await f.locator("input[type=number], input[type=range]").all()) await s.fill("8");
    await press(jur, "reviews.save", { feedback: "Akıcı ve anlaşılır bir oynanış.", submit: true });
    await jur.goto(`/etkinlik/${slug}/oyun/${g!.slug}`); await press(jur, "votes.cast");
    await shift("jury_due_at = now() - interval '2 minutes', voting_closes_at = now() - interval '1 minute'");
    await org.goto(`${y}/juri`); await press(org, "results.finalize"); await shift("results_at = now() - interval '1 second'");
    // Sürekli işleyicisi olmayan barındırmada zamanlı işleri ziyaretçi tetikler.
    await expect.poll(async () => { await fetch("http://localhost:3100/"); return (await sql("select announced_at from results where event_id = $1", [e!.id]))[0]?.announced_at ?? null; }, { timeout: 45_000, intervals: [1000] }).not.toBeNull();
  });

  await test.step("belge, arşiv, kalıcı sayfa", async () => {
    await org.goto(`${y}/belgeler`); await press(org, "certificates.issue"); expect((await sql("select kind from certificates where event_id = $1", [e!.id])).length).toBeGreaterThan(0);
    await org.goto(y); await press(org, "events.archive"); const v = await (await browser.newContext()).newPage();
    await v.goto("/arsiv?q=Sezon"); await expect(v.getByText("Sezon Denemesi").first()).toBeVisible(); await v.goto(`/etkinlik/${slug}`); await expect(v.getByText("Sezon Oyunu").first()).toBeVisible();
    expect(await v.content()).not.toContain(ACCOUNTS.aday); expect((await api(org.request, "faq.save", { eventId: e!.id, question: "Soru", answer: "Yanıt" })).status()).toBe(409);
  });
});
