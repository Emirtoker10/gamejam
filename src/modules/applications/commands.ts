import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { t, type Exec, type Tx } from "@/db/client";
import { issueLink } from "@/lib/auth";
import { command } from "@/lib/command";
import { env, isStudentEmail, studentDomains } from "@/lib/env";
import { badInput, conflict, forbidden, notFound } from "@/lib/errors";
import { fmtDateTime } from "@/lib/format";
import { bool, int, optFile, optText, reason, text, uuid } from "@/lib/input";
import { queueMail } from "@/lib/mail";
import { removeFile, saveUpload } from "@/lib/storage";
import { byApplication, byEvent, byInvitation, enqueue, getEvent, jsonOf, notify } from "../shared";
import { rankedApplications } from "./queries";

type Event = Awaited<ReturnType<typeof getEvent>>;

/** Dinamik alanlar, etkinliğin güncel form tanımına göre sunucuda doğrulanır. */
export function validateAnswers(fields: (typeof t.formFields.$inferSelect)[], raw: Record<string, string>) {
  const answers: Record<string, string> = {}, errors: Record<string, string> = {};
  for (const f of fields.filter((x) => x.isEnabled)) {
    const value = String(raw[f.key] ?? "").trim();
    const fail = (m: string) => (errors[`answers.${f.key}`] = m);
    if (!value || (f.type === "checkbox" && value !== "on")) { if (f.isRequired) fail("Bu alan zorunlu."); continue; }
    if (value.length > 3000) fail("En fazla 3000 karakter.");
    else if (f.type === "url" && !(/^https?:\/\//i.test(value) && URL.canParse(value))) fail("http(s):// ile başlayan bir adres girin.");
    else if (f.type === "number" && !Number.isFinite(Number(value.replace(",", ".")))) fail("Sayı girin.");
    else if (f.type === "select" && !f.options.includes(value)) fail("Listeden seçin.");
    else answers[f.key] = value;
  }
  if (Object.keys(errors).length) throw badInput("Lütfen işaretli alanları kontrol edin.", errors);
  return answers;
}

export const submit = command({
  name: "applications.submit", summary: "Başvuru yapar ya da süre içinde günceller", access: "user", limit: [20, 3600], maxBodyMb: 12,
  input: z.object({
    eventId: uuid, fullName: text(100, 5), studentNo: z.string().trim().regex(/^\d{9,12}$/, "Öğrenci numarası 9–12 haneli rakam olmalı."),
    phone: z.string().trim().regex(/^\+?[\d\s()-]{10,18}$/, "Telefon numarasını 05xx xxx xx xx biçiminde yazın."), departmentId: uuid,
    grade: int(0, 6), gpa: z.preprocess((v) => String(v ?? "").replace(",", "."), z.coerce.number({ error: "Sayı girin." }).min(0, "0–4 arası olmalı.").max(4, "0–4 arası olmalı.")),
    category: z.enum(["programmer", "designer"], "Kategori seçin."), transcript: optFile, answers: jsonOf(z.record(z.string(), z.string())).default({}),
    consent: bool,
  }),
  async run(ctx, { eventId, transcript, answers, consent, ...core }) {
    const { tx, user } = ctx;
    const event = await getEvent(tx, eventId);
    if (event.status !== "published") throw notFound("Etkinlik");
    if (!event.applyOpensAt || !event.applyClosesAt || ctx.now < event.applyOpensAt || ctx.now > event.applyClosesAt) throw forbidden("Bu etkinliğin başvuru süresi açık değil.");
    const [account] = await tx.select().from(t.users).where(eq(t.users.id, user.id));
    if (!account!.emailVerifiedAt || !isStudentEmail(account!.email)) throw forbidden(`Başvuru için üniversite e-postanızla (${studentDomains().map((d) => `@${d}`).join(", ")}) giriş yapmalısınız.`);
    if (!consent) throw badInput("Aydınlatma metnini onaylayın.", { consent: "Onay gerekli." });
    const [dep] = await tx.select().from(t.departments).where(and(eq(t.departments.id, core.departmentId), eq(t.departments.isActive, true)));
    if (!dep) throw badInput("Bölüm seçin.", { departmentId: "Listeden seçin." });
    const fields = await tx.select().from(t.formFields).where(eq(t.formFields.eventId, eventId));
    const values = { ...core, answers: validateAnswers(fields, answers), updatedAt: ctx.now };

    const [existing] = await tx.select().from(t.applications).where(and(eq(t.applications.eventId, eventId), eq(t.applications.userId, user.id))).for("update");
    if (existing && !["submitted", "withdrawn"].includes(existing.status)) throw conflict("Başvurunuz sonuçlandı, artık değiştirilemez.");
    if (!transcript && !existing?.transcriptFileId) throw badInput("Transkript yükleyin.", { transcript: "PDF transkript zorunlu." });
    let transcriptFileId = existing?.transcriptFileId ?? null;
    if (transcript) transcriptFileId = (await saveUpload(ctx, transcript, { rule: "transcript", scope: "private", kind: "transcript", eventId, field: "transcript" })).id;

    let id = existing?.id;
    if (existing) {
      // Kimlik ya da transkript değiştiyse öğrenci doğrulaması yeniden yapılır.
      const changed = transcript || existing.studentNo !== core.studentNo || existing.fullName !== core.fullName;
      await tx.update(t.applications).set({ ...values, transcriptFileId, status: "submitted", ...(changed && { studentStatus: "pending" as const }) }).where(eq(t.applications.id, existing.id));
      if (transcript && existing.transcriptFileId) await removeFile(tx, existing.transcriptFileId);
    } else {
      const [row] = await tx.insert(t.applications).values({ ...values, eventId, userId: user.id, email: account!.email, transcriptFileId, consentAt: ctx.now }).returning();
      id = row!.id;
      await queueMail(tx, { template: "application_received", to: account!.email, userId: user.id, eventId, vars: { ad: core.fullName, etkinlik: event.name, tarih: event.applyClosesAt, adres: `${env.APP_URL}/basvuru/${event.slug}` } });
    }
    await tx.update(t.users).set({ name: core.fullName, phone: core.phone }).where(eq(t.users.id, user.id));
    if (values.answers.github) await enqueue(tx, "github.fetch", { applicationId: id! });
    return { message: existing ? "Başvurunuz güncellendi." : "Başvurunuz alındı.", applicationId: id! };
  },
});

export const withdraw = command({
  name: "applications.withdraw", summary: "Kendi başvurusunu geri çeker",
  access: { rule: "başvuru sahibi", event: byApplication, check: async (ctx, i) => owns(ctx.tx, i.applicationId, ctx.user.id) },
  input: z.object({ applicationId: uuid }),
  async run(ctx, input) {
    const [row] = await ctx.tx.update(t.applications).set({ status: "withdrawn", updatedAt: ctx.now })
      .where(and(eq(t.applications.id, input.applicationId), inArray(t.applications.status, ["submitted", "reserve"]))).returning();
    if (!row) throw conflict("Sonuçlanmış başvuru geri çekilemez; daveti reddedebilirsiniz.");
    return { message: "Başvurunuz geri çekildi." };
  },
});
const owns = async (tx: Exec, applicationId: string, userId: string) =>
  (await tx.select({ id: t.applications.id }).from(t.applications).where(and(eq(t.applications.id, applicationId), eq(t.applications.userId, userId)))).length > 0;

export const score = command({
  name: "applications.score", summary: "Organizatörün bağımsız puanı ve özel notu", access: { can: "applications.review", event: byApplication },
  input: z.object({ applicationId: uuid, scores: jsonOf(z.record(uuid, z.coerce.number().int())), note: optText(2000) }),
  async run(ctx, input, { eventId }) {
    const criteria = await ctx.tx.select().from(t.criteria).where(and(eq(t.criteria.eventId, eventId), eq(t.criteria.scope, "application")));
    for (const [criterionId, value] of Object.entries(input.scores)) {
      const c = criteria.find((x) => x.id === criterionId);
      if (!c) throw notFound("Ölçüt");
      if (value < c.minScore || value > c.maxScore) throw badInput(`${c.name}: ${c.minScore}–${c.maxScore} arası puan verin.`);
      await ctx.tx.insert(t.applicationScores).values({ applicationId: input.applicationId, reviewerId: ctx.user.id, criterionId, score: value })
        .onConflictDoUpdate({ target: [t.applicationScores.applicationId, t.applicationScores.reviewerId, t.applicationScores.criterionId], set: { score: value } });
    }
    await ctx.tx.insert(t.applicationNotes).values({ applicationId: input.applicationId, reviewerId: ctx.user.id, body: input.note })
      .onConflictDoUpdate({ target: [t.applicationNotes.applicationId, t.applicationNotes.reviewerId], set: { body: input.note, updatedAt: ctx.now } });
    return { message: "Puanınız kaydedildi." };
  },
});

export const verifyStudent = command({
  name: "applications.verifyStudent", summary: "Öğrenci durumunu transkripte bakarak onaylar/reddeder", access: { can: "applications.review", event: byApplication },
  input: z.object({ applicationId: uuid, status: z.enum(["verified", "rejected", "pending"]) }),
  async run(ctx, input) {
    await ctx.tx.update(t.applications).set({ studentStatus: input.status }).where(eq(t.applications.id, input.applicationId));
    ctx.audit({ status: input.status });
    return { message: "Öğrenci durumu güncellendi." };
  },
});

export const refreshGithub = command({
  name: "applications.refreshGithub", summary: "GitHub özetini arka planda yeniler", access: { can: "applications.review", event: byApplication }, limit: [60, 3600],
  input: z.object({ applicationId: uuid }),
  async run(ctx, input) { await enqueue(ctx.tx, "github.fetch", { applicationId: input.applicationId }); return { message: "GitHub bilgisi arka planda yenileniyor." }; },
});

/* ── Kontenjan ve davet ── */
type Category = "programmer" | "designer";
export async function seatsTaken(tx: Exec, eventId: string, category: Category) {
  const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.invitations).innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId))
    .where(and(eq(t.applications.eventId, eventId), eq(t.applications.category, category), inArray(t.invitations.status, ["pending", "accepted"])));
  return row!.n;
}
const quota = (e: Event, c: Category) => (c === "programmer" ? e.quotaProgrammer : e.quotaDesigner);

/** Çağıran, etkinlik satırını FOR UPDATE ile kilitlemiş olmalı: kontenjan sayımı ile davet arasına başka kabul giremez. */
async function invite(tx: Tx, event: Event, app: typeof t.applications.$inferSelect, now: Date) {
  if (event.config.application.requireVerified && app.studentStatus !== "verified") throw conflict(`${app.fullName}: öğrenci durumu doğrulanmadan kabul edilemez.`);
  if ((await seatsTaken(tx, event.id, app.category)) >= quota(event, app.category)) throw conflict(`${app.category === "programmer" ? "Programcı" : "Tasarımcı"} kontenjanı dolu.`);
  const byDays = new Date(+now + event.config.application.inviteDays * 86_400_000);
  const expiresAt = event.confirmBy && event.confirmBy > now && event.confirmBy < byDays ? event.confirmBy : byDays;
  await tx.insert(t.invitations).values({ applicationId: app.id, expiresAt })
    .onConflictDoUpdate({ target: t.invitations.applicationId, set: { status: "pending", expiresAt, respondedAt: null } });
  const link = await issueLink(tx, app.userId, "activation", `/basvuru/${event.slug}`, expiresAt);
  await queueMail(tx, { template: "application_accepted", to: app.email, userId: app.userId, eventId: event.id, link, vars: { ad: app.fullName, etkinlik: event.name, tarih: expiresAt } });
  await notify(tx, [app.userId], { eventId: event.id, title: `${event.name}: kabul edildiniz`, body: `Katılımınızı ${fmtDateTime(expiresAt)} tarihine kadar onaylayın.`, link: `/basvuru/${event.slug}` });
}

async function decideOne(tx: Tx, event: Event, app: typeof t.applications.$inferSelect, status: "accepted" | "reserve" | "rejected", d: { reason: string; by: string | null; now: Date; rank?: number }) {
  if (app.status === "withdrawn") throw conflict("Geri çekilmiş başvuru için karar verilemez.");
  const [inv] = await tx.select().from(t.invitations).where(eq(t.invitations.applicationId, app.id));
  if (inv?.status === "accepted") throw conflict("Katılımını onaylamış adayın kararı değiştirilemez; önce katılımcıyı etkinlikten ayırın.");
  if (status === "accepted" && app.status === "accepted" && inv?.status === "pending") return;
  let reserveRank: number | null = null;
  if (status === "reserve") {
    const [last] = await tx.select({ n: sql<number>`coalesce(max(${t.applications.reserveRank}), 0)::int` }).from(t.applications)
      .where(and(eq(t.applications.eventId, event.id), eq(t.applications.category, app.category), eq(t.applications.status, "reserve")));
    reserveRank = d.rank ?? last!.n + 1;
  }
  if (status !== "accepted" && inv) await tx.delete(t.invitations).where(eq(t.invitations.id, inv.id));
  if (status === "accepted") await invite(tx, event, app, d.now);
  else await queueMail(tx, { template: status === "reserve" ? "application_reserve" : "application_rejected", to: app.email, userId: app.userId, eventId: event.id, vars: { ad: app.fullName, etkinlik: event.name, sira: String(reserveRank ?? "") } });
  await tx.update(t.applications).set({ status, reserveRank, decisionReason: d.reason, decidedBy: d.by, decidedAt: d.now }).where(eq(t.applications.id, app.id));
}

export const decide = command({
  name: "applications.decide", summary: "Gerekçeli manuel karar: asil, yedek, ret", access: { can: "applications.review", event: byApplication },
  input: z.object({ applicationId: uuid, status: z.enum(["accepted", "reserve", "rejected"]), reason }),
  async run(ctx, input, { eventId }) {
    const event = await getEvent(ctx.tx, eventId, true);
    const [app] = await ctx.tx.select().from(t.applications).where(eq(t.applications.id, input.applicationId)).for("update");
    await decideOne(ctx.tx, event, app!, input.status, { reason: input.reason, by: ctx.user.id, now: ctx.now });
    ctx.audit({ status: input.status, reason: input.reason });
    return { message: { accepted: "Asil listeye alındı, davet gönderiliyor.", reserve: "Yedek listeye alındı.", rejected: "Başvuru reddedildi." }[input.status] };
  },
});

export const autoSelect = command({
  name: "applications.autoSelect", summary: "Puan sıralamasına göre asil/yedek/ret listelerini uygular", access: { can: "applications.review", event: byEvent },
  input: z.object({ eventId: uuid, reserves: int(0, 200), rejectRest: bool }),
  async run(ctx, input) {
    const event = await getEvent(ctx.tx, input.eventId, true);
    const { rows } = await rankedApplications(ctx.tx, event, { status: "submitted", sort: "score", pageSize: 5000, page: 1 });
    const count = { accepted: 0, reserve: 0, rejected: 0 };
    for (const category of ["programmer", "designer"] as const) {
      const pool = rows.filter((r) => r.category === category && (!event.config.application.requireVerified || r.studentStatus === "verified"));
      const free = Math.max(0, quota(event, category) - (await seatsTaken(ctx.tx, event.id, category)));
      for (const [i, row] of pool.entries()) {
        const status = i < free ? "accepted" : i < free + input.reserves ? "reserve" : "rejected";
        if (status === "rejected" && !input.rejectRest) continue;
        const [app] = await ctx.tx.select().from(t.applications).where(eq(t.applications.id, row.id));
        await decideOne(ctx.tx, event, app!, status, { reason: `Puan sıralaması: ${i + 1}. sıra, ${row.total.toFixed(1)} puan`, by: ctx.user.id, now: ctx.now });
        count[status]++;
      }
    }
    ctx.audit(count);
    return { message: `${count.accepted} asil, ${count.reserve} yedek, ${count.rejected} ret kaydedildi.` };
  },
});

/** Boşalan yerler için sıradaki yedekleri davet eder. Davet süresi dolduğunda, reddedildiğinde ya da ayrılıkta çalışır. */
export async function inviteReserves(tx: Tx, eventId: string, now = new Date()) {
  const event = await getEvent(tx, eventId, true);
  if (!event.config.application.autoInviteReserve || event.status !== "published" || (event.jamStartsAt && event.jamStartsAt <= now)) return 0;
  let invited = 0;
  for (const category of ["programmer", "designer"] as const) {
    const free = quota(event, category) - (await seatsTaken(tx, eventId, category));
    if (free <= 0) continue;
    const next = await tx.select().from(t.applications).where(and(eq(t.applications.eventId, eventId), eq(t.applications.category, category), eq(t.applications.status, "reserve"),
      event.config.application.requireVerified ? eq(t.applications.studentStatus, "verified") : isNotNull(t.applications.id))).orderBy(asc(t.applications.reserveRank)).limit(free);
    for (const app of next) { await decideOne(tx, event, app, "accepted", { reason: "Yedekten otomatik davet", by: null, now }); invited++; }
  }
  return invited;
}

export const respond = command({
  name: "invitations.respond", summary: "Adayın katılımını onaylaması ya da reddetmesi",
  access: { rule: "davet edilen aday", event: byInvitation, check: async (ctx, i) => (await ctx.tx.select({ id: t.invitations.id }).from(t.invitations)
    .innerJoin(t.applications, eq(t.applications.id, t.invitations.applicationId)).where(and(eq(t.invitations.id, i.invitationId), eq(t.applications.userId, ctx.user.id)))).length > 0 },
  input: z.object({ invitationId: uuid, accept: bool }),
  async run(ctx, input, { eventId }) {
    const event = await getEvent(ctx.tx, eventId, true);
    const [inv] = await ctx.tx.select().from(t.invitations).where(eq(t.invitations.id, input.invitationId)).for("update");
    if (inv!.status !== "pending") throw conflict("Bu davet zaten yanıtlanmış ya da süresi dolmuş.");
    if (inv!.expiresAt < ctx.now) throw conflict("Davetin süresi dolmuş.");
    const [app] = await ctx.tx.update(t.invitations).set({ status: input.accept ? "accepted" : "declined", respondedAt: ctx.now }).where(eq(t.invitations.id, inv!.id)).returning();
    const [application] = await ctx.tx.select().from(t.applications).where(eq(t.applications.id, app!.applicationId));
    if (input.accept) {
      await ctx.tx.insert(t.eventMembers).values({ eventId, userId: ctx.user.id, role: "participant", category: application!.category })
        .onConflictDoUpdate({ target: [t.eventMembers.eventId, t.eventMembers.userId, t.eventMembers.role], set: { isActive: true, leftReason: null, category: application!.category } });
      return { redirect: `/panel/${event.slug}`, message: "Katılımınız onaylandı." };
    }
    await inviteReserves(ctx.tx, eventId, ctx.now);
    return { message: "Daveti reddettiniz. Yeriniz sıradaki adaya açıldı." };
  },
});
