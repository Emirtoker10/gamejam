import { and, eq, inArray, isNotNull, isNull, lte, lt, sql } from "drizzle-orm";
import { db, t } from "@/db/client";
import { randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import { fetchGithub, githubLogin } from "@/lib/github";
import { deliverPending, queueMail } from "@/lib/mail";
import { readStored, unlinkStored } from "@/lib/blob";
import { removeFile } from "@/lib/storage";
import { inviteReserves } from "../applications/commands";
import { attendanceReport } from "../attendance/queries";
import { publishAnnouncement } from "../comms/commands";
import { extractWeb } from "../jam/archive-file";
import { announceResults } from "../jury/commands";
import { membersOf, notify } from "../shared";

/* ── Kuyruktaki uzun işler ── */
const HANDLERS: Record<string, (p: Record<string, string>) => Promise<void>> = {
  async "github.fetch"(p) {
    const [app] = await db.select().from(t.applications).where(eq(t.applications.id, p.applicationId!));
    const login = githubLogin(app?.answers.github);
    if (!app || !login) return;
    const result = await fetchGithub(login);
    const values = { applicationId: app.id, ...result, fetchedAt: new Date() };
    // Kesintide daha önce alınmış veri silinmez.
    if (result.status === "unavailable") await db.insert(t.githubSnapshots).values(values).onConflictDoNothing();
    else await db.insert(t.githubSnapshots).values(values).onConflictDoUpdate({ target: t.githubSnapshots.applicationId, set: values });
  },
  async "game.extract"(p) {
    const [v] = await db.select({ id: t.gameVersions.id, key: t.files.storageKey, playKey: t.gameVersions.playKey }).from(t.gameVersions).innerJoin(t.files, eq(t.files.id, t.gameVersions.fileId)).where(eq(t.gameVersions.id, p.versionId!));
    if (!v || v.playKey) return;
    const playKey = `play/${randomToken(18)}`;
    try { await extractWeb(await readStored(v.key), p.root ?? "", playKey); } catch (e) { await unlinkStored(playKey); throw e; }
    await db.update(t.gameVersions).set({ playKey }).where(eq(t.gameVersions.id, v.id));
  },
  async "file.unlink"(p) { await unlinkStored(p.key!); },
};

export async function runJobs(limit = 10) {
  let done = 0;
  for (let i = 0; i < limit; i++) {
    // Deneme sayısı ve sonraki zaman önce yazılır; işleyici çökerse iş kaybolmaz, 2 dk sonra yeniden alınır.
    const { rows } = await db.execute<{ id: string; type: string; payload: Record<string, string>; attempts: number }>(sql`
      update jobs set attempts = attempts + 1, run_at = now() + interval '2 minutes'
      where id = (select id from jobs where status = 'queued' and run_at <= now() order by run_at limit 1 for update skip locked) returning id, type, payload, attempts`);
    const job = rows[0];
    if (!job) break;
    try {
      const handler = HANDLERS[job.type];
      if (!handler) throw new Error(`Bilinmeyen iş: ${job.type}`);
      await handler(job.payload);
      await db.update(t.jobs).set({ status: "done", lastError: null }).where(eq(t.jobs.id, job.id));
      done++;
    } catch (error) {
      await db.update(t.jobs).set({ status: job.attempts >= 5 ? "failed" : "queued", lastError: String((error as Error).message).slice(0, 300) }).where(eq(t.jobs.id, job.id));
    }
  }
  return done;
}

/* ── Zamanlanmış işler: hepsi yinelenebilir (idempotent) ── */
export async function runSchedule(now = new Date()) {
  // 1) Süresi dolan davetler → yedek çağrısı
  const expired = await db.select({ eventId: t.applications.eventId }).from(t.invitations).innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId)).where(and(eq(t.invitations.status, "pending"), lt(t.invitations.expiresAt, now)));
  for (const eventId of new Set(expired.map((e) => e.eventId))) await db.transaction(async (tx) => {
    await tx.select().from(t.events).where(eq(t.events.id, eventId)).for("update");
    const apps = tx.select({ id: t.applications.id }).from(t.applications).where(eq(t.applications.eventId, eventId));
    await tx.update(t.invitations).set({ status: "expired" }).where(and(eq(t.invitations.status, "pending"), lt(t.invitations.expiresAt, now), inArray(t.invitations.applicationId, apps)));
    await inviteReserves(tx, eventId, now);
  });

  // 2) Planlı duyurular
  for (const a of await db.select({ id: t.announcements.id }).from(t.announcements).where(and(isNull(t.announcements.publishedAt), lte(t.announcements.publishAt, now)))) await db.transaction((tx) => publishAnnouncement(tx, a.id, now));

  const live = await db.select().from(t.events).where(eq(t.events.status, "published"));
  for (const e of live) {
    // 3) Yarışma teması bildirimi (metin değil, yalnızca bağlantı)
    await db.transaction(async (tx) => {
      const [s] = await tx.update(t.eventSecrets).set({ announcedAt: now }).where(and(eq(t.eventSecrets.eventId, e.id), isNull(t.eventSecrets.announcedAt), lte(t.eventSecrets.revealAt, now))).returning();
      if (s) await notify(tx, (await membersOf(tx, e.id, ["participant", "instructor", "assistant", "organizer"])).map((p) => p.id), { eventId: e.id, title: "Yarışma teması açıklandı", link: `/panel/${e.slug}/takim`, dedupeKey: `theme:${e.id}` });
    });
    // 4) Sonuçların planlanan zamanda açıklanması
    if (e.resultsAt && e.resultsAt <= now) await db.transaction(async (tx) => {
      const [r] = await tx.select().from(t.results).where(and(eq(t.results.eventId, e.id), isNull(t.results.announcedAt))).for("update");
      if (r) await announceResults(tx, e.id, now);
    });
    await reminders(e, now);
  }

  // 5) Temizlik ve veri saklama süresi
  await db.delete(t.sessions).where(lt(t.sessions.expiresAt, now));
  await db.delete(t.authTokens).where(lt(t.authTokens.expiresAt, new Date(+now - 7 * 86_400_000)));
  await db.execute(sql`delete from rate_limits where reset_at < now()`);
  await db.delete(t.jobs).where(and(eq(t.jobs.status, "done"), lt(t.jobs.createdAt, new Date(+now - 7 * 86_400_000))));
  await purgeTranscripts(now);
}

/** Etkinlik bitiminden `retention.transcriptDays` gün sonra transkriptler kalıcı silinir. */
export async function purgeTranscripts(now: Date) {
  const rows = await db.select({ id: t.applications.id, fileId: t.applications.transcriptFileId }).from(t.applications).innerJoin(t.events, eq(t.events.id, t.applications.eventId))
    .where(and(isNotNull(t.applications.transcriptFileId), sql`coalesce(${t.events.resultsAt}, ${t.events.jamEndsAt}) + make_interval(days => (${t.events.config}->'retention'->>'transcriptDays')::int) < ${now.toISOString()}::timestamptz`)).limit(200);
  for (const r of rows) await db.transaction(async (tx) => { await tx.update(t.applications).set({ transcriptFileId: null }).where(eq(t.applications.id, r.id)); await removeFile(tx, r.fileId!); });
  return rows.length;
}

const within = (d: Date | null, now: Date, hours: number) => d !== null && d > now && +d - +now <= hours * 3600_000;

/** Hatırlatmalar dedupeKey ile en çok bir kez gider. */
async function reminders(e: typeof t.events.$inferSelect, now: Date) {
  const send = async (people: { id: string; name: string; email: string }[], key: string, title: string, body: string, path: string) => {
    if (!people.length) return;
    await notify(db, people.map((p) => p.id), { eventId: e.id, title, body, link: path, dedupeKey: `${key}:${e.id}` });
    for (const p of people) await queueMail(db, { template: "reminder", to: p.email, userId: p.id, eventId: e.id, dedupeKey: `${key}:${e.id}:${p.id}`, vars: { ad: p.name, etkinlik: e.name, baslik: title, metin: body, adres: env.APP_URL + path } });
  };
  // Kabul onayı
  const pending = await db.select({ id: t.users.id, name: t.users.name, email: t.users.email, at: t.invitations.expiresAt }).from(t.invitations).innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId)).innerJoin(t.users, eq(t.users.id, t.applications.userId))
    .where(and(eq(t.applications.eventId, e.id), eq(t.invitations.status, "pending"), lte(t.invitations.expiresAt, new Date(+now + 24 * 3600_000))));
  for (const p of pending) await send([p], `rem-invite`, "Katılımınızı onaylayın", `Davetiniz ${fmtDateTime(p.at)} tarihinde sona eriyor.`, `/basvuru/${e.slug}`);
  // Başvuru kapanışı: giriş yapmış ama başvurmamışlara değil, genel duyuruya bırakılır; başvuranlara güncelleme hatırlatılır.
  if (within(e.applyClosesAt, now, 24)) {
    const people = await db.select({ id: t.users.id, name: t.users.name, email: t.users.email }).from(t.applications).innerJoin(t.users, eq(t.users.id, t.applications.userId)).where(and(eq(t.applications.eventId, e.id), eq(t.applications.status, "submitted")));
    await send(people, "rem-apply", "Başvurular kapanıyor", `Başvurunuzu ${fmtDateTime(e.applyClosesAt)} tarihine kadar güncelleyebilirsiniz.`, `/basvuru/${e.slug}`);
  }
  // Yaklaşan eğitim
  for (const tr of await db.select().from(t.trainings).where(and(eq(t.trainings.eventId, e.id), sql`${t.trainings.startsAt} between ${now.toISOString()}::timestamptz and ${now.toISOString()}::timestamptz + interval '24 hours'`)))
    await send(await membersOf(db, e.id, ["participant"]), `rem-tr-${tr.id}`, `Yarın: ${tr.title}`, `${fmtDateTime(tr.startsAt)}, ${tr.location}`, `/panel/${e.slug}/egitimler/${tr.id}`);
  // Yaratıcı girdi eksikleri
  if (within(e.inputsDueAt, now, 24)) {
    const done = new Set((await db.select({ id: t.creativeInputs.userId }).from(t.creativeInputs).where(eq(t.creativeInputs.eventId, e.id))).map((r) => r.id));
    await send((await membersOf(db, e.id, ["participant"])).filter((p) => !done.has(p.id)), "rem-inputs", "Yaratıcı girdileriniz eksik", `Son tarih: ${fmtDateTime(e.inputsDueAt)}`, `/panel/${e.slug}/girdiler`);
  }
  // Oyun teslimi
  if (within(e.jamEndsAt, now, 6)) {
    const { rows } = await db.execute<{ id: string; name: string; email: string }>(sql`select u.id, u.name, u.email from team_members m join users u on u.id = m.user_id where m.event_id = ${e.id} and m.left_at is null
      and not exists (select 1 from games g join game_versions v on v.game_id = g.id where g.team_id = m.team_id)`);
    await send(rows, "rem-submit", "Oyununuz henüz teslim edilmedi", `Son tarih: ${fmtDateTime(e.jamEndsAt)}`, `/panel/${e.slug}/oyun`);
  }
  // Jüri
  if (within(e.juryDueAt, now, 24)) {
    const { rows } = await db.execute<{ id: string; name: string; email: string }>(sql`select u.id, u.name, u.email from event_members m join users u on u.id = m.user_id where m.event_id = ${e.id} and m.role = 'jury' and m.is_active
      and (select count(*) from jury_reviews r join games g on g.id = r.game_id where g.event_id = ${e.id} and r.juror_id = m.user_id and r.status = 'submitted') < (select count(distinct g.id) from games g join game_versions v on v.game_id = g.id where g.event_id = ${e.id})`);
    await send(rows, "rem-jury", "Eksik değerlendirmeleriniz var", `Son tarih: ${fmtDateTime(e.juryDueAt)}`, `/panel/${e.slug}/juri`);
  }
  // Devamsızlık uyarısı
  if (e.campStartsAt && e.campStartsAt <= now && (!e.jamStartsAt || e.jamStartsAt > now)) {
    const report = await attendanceReport(db, e.id);
    for (const level of ["warning", "failing"] as const) await send(report.rows.filter((r) => r.standing === level).map((r) => ({ id: r.userId, name: r.name, email: r.email })), `att-${level}`,
      level === "warning" ? "Devam oranınız sınıra yaklaştı" : "Devam koşulunun altındasınız", `Zorunlu devam oranı %${report.config.minRate}.`, `/panel/${e.slug}/yoklama`);
  }
}

async function claim(name: string, seconds: number) {
  const { rows } = await db.execute(sql`insert into rate_limits (key, count, reset_at) values (${`kilit:${name}`}, 1, now() + make_interval(secs => ${seconds}))
    on conflict (key) do update set reset_at = excluded.reset_at where rate_limits.reset_at < now() returning key`);
  return rows.length > 0;
}

let busy = false;
let lastSchedule = 0;
/** `shared`: kalıcı işleyicisi olmayan barındırmada her süreç dener; zamanlanmış işleri 30 saniyede bir yalnızca biri yürütür. */
export async function tick(shared = false) {
  if (busy) return;
  busy = true;
  try {
    await runJobs();
    if (shared ? await claim("isleyici", 30) : Date.now() - lastSchedule > 30_000) { lastSchedule = Date.now(); await runSchedule(); }
    await deliverPending();
  } catch (error) {
    console.error("[işleyici]", (error as Error).message);
  } finally { busy = false; }
}
