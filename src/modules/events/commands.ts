import { and, eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";
import { t, type Exec } from "@/db/client";
import { issueLink } from "@/lib/auth";
import { command } from "@/lib/command";
import { badInput, conflict, notFound } from "@/lib/errors";
import { slugify } from "@/lib/format";
import { bool, email, hexColor, int, optDateTime, optFile, optText, optUuid, reason, text, uuid } from "@/lib/input";
import { queueMail, TEMPLATES, type TemplateKey } from "@/lib/mail";
import { saveUpload } from "@/lib/storage";
import { weightsValid } from "../applications/rules";
import { ensureUser } from "../identity/commands";
import { byEvent, byRow, getEvent, jsonOf, notify } from "../shared";
import { buildSnapshot } from "./archive";
import { contrast } from "./color";
import { configSchema, defaultConfig, defaultLayout, FONTS, SECTIONS, type FontKey, type SectionKey } from "./config";
import { dateErrors } from "./rules";

const DEFAULT_FIELDS = [
  { key: "github", label: "GitHub kullanıcı adı ya da bağlantısı", type: "text" as const },
  { key: "portfolyo", label: "Portfolyo bağlantısı", type: "url" as const },
  { key: "deneyim", label: "Önceki oyun geliştirme deneyimin", type: "textarea" as const },
  { key: "teknolojiler", label: "Bildiğin teknoloji ve araçlar", type: "text" as const },
  { key: "motivasyon", label: "Neden katılmak istiyorsun?", type: "textarea" as const },
];
const DEFAULT_CRITERIA = {
  application: [["Akademik durum", 30], ["Teknik / sanatsal yetkinlik", 40], ["Motivasyon", 30]],
  jury: [["Oynanış", 35], ["Özgünlük", 25], ["Görsel ve ses", 20], ["Temaya uygunluk", 20]],
} as const;
export const CERT_KINDS = { participant: "Katılım belgesi", instructor: "Eğitmen teşekkür belgesi", assistant: "Yardımcı eğitmen teşekkür belgesi", jury: "Jüri teşekkür belgesi", award: "Ödül belgesi" } as const;
export type CertKind = keyof typeof CERT_KINDS;
const CERT_BODY: Record<CertKind, string> = {
  participant: "{{etkinlik}} kapsamındaki eğitim kampını ve Game Jam yarışmasını başarıyla tamamlamıştır.",
  instructor: "{{etkinlik}} kapsamında verdiği eğitimlerle katılımcılara yol göstermiştir.",
  assistant: "{{etkinlik}} eğitimlerinde yardımcı eğitmen olarak görev almıştır.",
  jury: "{{etkinlik}} yarışmasında jüri üyesi olarak değerlendirme yapmıştır.",
  award: "{{etkinlik}} yarışmasında “{{odul}}” ödülünü kazanmıştır.",
};
const GROUNDS = [["#12383d", "#f4a62a", "#fff3df"], ["#0f3b3a", "#e2a32b", "#f1efe6"], ["#3a1530", "#ef7d57", "#f4e9e1"], ["#1f2a1c", "#c9d65b", "#f0f1e4"]] as const;

async function uniqueSlug(tx: Exec, base: string) {
  const rows = await tx.select({ slug: t.events.slug }).from(t.events).where(sql`${t.events.slug} like ${`${base}%`}`);
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

export const createEvent = command({
  name: "events.create", summary: "Etkinlik oluşturur; istenirse önceki etkinliğin ayarlarını kopyalar", access: "admin",
  input: z.object({ name: text(120, 3), year: int(2020, 2100), copyFromId: optUuid }),
  async run(ctx, input) {
    const { tx } = ctx;
    const source = input.copyFromId ? await getEvent(tx, input.copyFromId) : null;
    const [event] = await tx.insert(t.events).values({
      name: input.name, year: input.year, slug: await uniqueSlug(tx, slugify(`${input.name} ${input.name.includes(String(input.year)) ? "" : input.year}`)),
      config: source ? configSchema.parse(source.config) : defaultConfig(), copiedFromId: source?.id ?? null,
      ...(source && {
        tagline: source.tagline, description: source.description, location: source.location, contactEmail: source.contactEmail,
        contactPhone: source.contactPhone, rules: source.rules, quotaProgrammer: source.quotaProgrammer, quotaDesigner: source.quotaDesigner,
      }),
    }).returning();
    const eventId = event!.id;
    await tx.insert(t.eventMembers).values({ eventId, userId: ctx.user.id, role: "organizer" });

    const strip = <T extends { eventId: string | null }>(rows: T[]) => rows.map((r) => { const { id: _id, ...rest } = r as T & { id?: string }; return { ...rest, eventId } as T; });
    // Tema ayrı satır olarak KOPYALANIR; yeni etkinlikte değişen renk eskisini etkilemez.
    const [theme] = source ? await tx.select().from(t.eventThemes).where(eq(t.eventThemes.eventId, source.id)) : [];
    const [ground, accent, thread] = GROUNDS[input.year % GROUNDS.length]!;
    await tx.insert(t.eventThemes).values(theme ? { ...theme, eventId } : { eventId, ground, accent, thread, font: "gabarito", layout: defaultLayout() });

    const fields = source ? await tx.select().from(t.formFields).where(eq(t.formFields.eventId, source.id)) : [];
    await tx.insert(t.formFields).values(fields.length ? strip(fields) : DEFAULT_FIELDS.map((f, position) => ({ ...f, eventId, position })));
    const criteria = source ? await tx.select().from(t.criteria).where(eq(t.criteria.eventId, source.id)) : [];
    await tx.insert(t.criteria).values(criteria.length ? strip(criteria) : (["application", "jury"] as const).flatMap((scope) =>
      DEFAULT_CRITERIA[scope].map(([name, weight], position) => ({ eventId, scope, name, weight, position }))));
    const certs = source ? await tx.select().from(t.certificateTemplates).where(eq(t.certificateTemplates.eventId, source.id)) : [];
    await tx.insert(t.certificateTemplates).values(certs.length ? strip(certs) : (Object.keys(CERT_KINDS) as CertKind[]).map((kind) => ({ eventId, kind, title: CERT_KINDS[kind], body: CERT_BODY[kind], signatory: "Etkinlik Koordinatörü" })));
    if (source) {
      const faqs = await tx.select().from(t.faqs).where(eq(t.faqs.eventId, source.id));
      if (faqs.length) await tx.insert(t.faqs).values(strip(faqs));
      const mails = await tx.select().from(t.emailTemplates).where(eq(t.emailTemplates.eventId, source.id));
      if (mails.length) await tx.insert(t.emailTemplates).values(strip(mails));
      // Ödül tanımları kopyalanır, kazananlar kopyalanmaz; ölçüte bağlı ödül yeni etkinliğin aynı sıradaki ölçütüne bağlanır.
      const awards = await tx.select().from(t.awards).where(eq(t.awards.eventId, source.id));
      const fresh = await tx.select().from(t.criteria).where(eq(t.criteria.eventId, eventId));
      const twin = (id: string | null) => { const old = criteria.find((c) => c.id === id); return fresh.find((c) => old && c.scope === old.scope && c.name === old.name && c.position === old.position)?.id ?? null; };
      if (awards.length) await tx.insert(t.awards).values(strip(awards).map((a) => ({ ...a, criterionId: twin(a.criterionId), winnerGameId: null })));
    } else {
      await tx.insert(t.awards).values([1, 2, 3].map((rank) => ({ eventId, name: `${rank}. lik ödülü`.replace("1. lik", "Birincilik").replace("2. lik", "İkincilik").replace("3. lik", "Üçüncülük"), basis: "overall" as const, rank, position: rank })));
      await tx.insert(t.awards).values({ eventId, name: "Halkın favorisi", basis: "public", position: 4 });
    }
    ctx.audit({ eventId, copyFromId: source?.id });
    return { redirect: `/yonetim/${event!.slug}/ayarlar`, eventId };
  },
});

export const updateEvent = command({
  name: "events.update", summary: "Etkinlik bilgilerini, tarihlerini ve kontenjanlarını günceller", access: { can: "event.manage", event: byEvent },
  input: z.object({
    eventId: uuid, name: text(120, 3), year: int(2020, 2100), tagline: optText(160), description: optText(5000), location: optText(200),
    contactEmail: z.union([z.literal(""), email]).default(""), contactPhone: optText(30), rules: optText(10000), isListed: bool,
    quotaProgrammer: int(0, 500), quotaDesigner: int(0, 500),
    applyOpensAt: optDateTime, applyClosesAt: optDateTime, confirmBy: optDateTime, campStartsAt: optDateTime, campEndsAt: optDateTime, inputsDueAt: optDateTime,
    jamStartsAt: optDateTime, jamEndsAt: optDateTime, juryDueAt: optDateTime, votingOpensAt: optDateTime, votingClosesAt: optDateTime, resultsAt: optDateTime,
  }),
  async run(ctx, { eventId, ...values }) {
    const before = await getEvent(ctx.tx, eventId, true);
    const errors = dateErrors(values);
    if (Object.keys(errors).length) throw badInput("Tarihlerin sırası tutmuyor.", errors);
    if (before.jamEndsAt && +before.jamEndsAt !== +(values.jamEndsAt ?? 0) && before.jamStartsAt && before.jamStartsAt <= ctx.now) {
      throw badInput("Yarışma başladıktan sonra bitiş tarihi yalnızca “Süre uzat” ile gerekçeli değiştirilebilir.", { jamEndsAt: "Süre uzatmayı kullanın." });
    }
    await ctx.tx.update(t.events).set(values).where(eq(t.events.id, eventId));
    return { message: "Etkinlik kaydedildi." };
  },
});

const list = (v: unknown) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v);
export const updateConfig = command({
  name: "events.updateConfig", summary: "İş kuralı ayarlarını günceller (öncelik, devam, takım, jüri, belge…)", access: { can: "event.manage", event: byEvent },
  input: z.object({ eventId: uuid, config: jsonOf(z.record(z.string(), z.unknown())) }),
  async run(ctx, input) {
    const before = await getEvent(ctx.tx, input.eventId, true);
    const merged: Record<string, unknown> = { ...before.config };
    for (const [k, v] of Object.entries(input.config)) merged[k] = { ...(merged[k] as object), ...(v as object) };
    const app = merged.application as Record<string, unknown>;
    app.priorityGrades = (list(app.priorityGrades) as unknown[]).map(Number);
    const jury = merged.jury as Record<string, unknown>;
    jury.tieBreakers = list(jury.tieBreakers);
    const parsed = configSchema.safeParse(merged);
    if (!parsed.success) throw badInput("Ayarlar geçersiz.", Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
    const cfg = parsed.data;
    if (cfg.attendance.warnRate < cfg.attendance.minRate) throw badInput("Uyarı eşiği, zorunlu devam oranından küçük olamaz.", { "attendance.warnRate": "Daha büyük olmalı." });
    if (new Set(cfg.creative.fields.map((f) => f.key)).size !== cfg.creative.fields.length) throw badInput("Yaratıcı girdi anahtarları benzersiz olmalı.");
    await ctx.tx.update(t.events).set({ config: cfg }).where(eq(t.events.id, input.eventId));
    ctx.audit({ sections: Object.keys(input.config) });
    return { message: "Kurallar kaydedildi." };
  },
});

export const setStatus = command({
  name: "events.setStatus", summary: "Taslak ↔ yayın", access: { can: "event.manage", event: byEvent },
  input: z.object({ eventId: uuid, status: z.enum(["draft", "published"]) }),
  async run(ctx, input) {
    const e = await getEvent(ctx.tx, input.eventId, true);
    if (input.status === "published" && (!e.applyOpensAt || !e.applyClosesAt || !e.jamStartsAt || !e.jamEndsAt)) throw badInput("Yayınlamadan önce başvuru ve yarışma tarihlerini girin.");
    await ctx.tx.update(t.events).set({ status: input.status }).where(eq(t.events.id, e.id));
    ctx.audit({ status: input.status });
    return { message: input.status === "published" ? "Etkinlik yayında." : "Etkinlik taslağa alındı." };
  },
});

export const archiveEvent = command({
  name: "events.archive", summary: "Etkinliği salt okunur arşive kaldırır ve anlık görüntüsünü saklar", access: { can: "event.manage", event: byEvent },
  input: z.object({ eventId: uuid }),
  async run(ctx, input) {
    const e = await getEvent(ctx.tx, input.eventId, true);
    if (!e.resultsAt || e.resultsAt > ctx.now) throw badInput("Etkinlik, sonuçlar açıklandıktan sonra arşivlenebilir.");
    const snapshot = await buildSnapshot(ctx.tx, e.id);
    await ctx.tx.update(t.events).set({ status: "archived", archivedAt: ctx.now, archiveSnapshot: snapshot }).where(eq(t.events.id, e.id));
    return { message: "Etkinlik arşivlendi." };
  },
});

export const reopenEvent = command({
  name: "events.reopen", summary: "Arşivi yeniden açar (yalnızca sistem yöneticisi, gerekçeli)", access: "admin", input: z.object({ eventId: uuid, reason }),
  async run(ctx, input) {
    await ctx.tx.update(t.events).set({ status: "published", archivedAt: null }).where(and(eq(t.events.id, input.eventId), eq(t.events.status, "archived")));
    ctx.audit({ reason: input.reason });
    return { message: "Etkinlik yeniden açıldı." };
  },
});

export const updateTheme = command({
  name: "theme.update", summary: "Etkinliğin görsel temasını günceller", access: { can: "event.manage", event: byEvent },
  input: z.object({
    eventId: uuid, ground: hexColor, accent: hexColor, thread: hexColor, font: z.enum(Object.keys(FONTS) as [FontKey]),
    hero: z.enum(["weave", "cover", "plain"]),
    sections: jsonOf(z.array(z.object({ key: z.enum(Object.keys(SECTIONS) as [SectionKey]), on: z.boolean() })).max(20)),
    logo: optFile, cover: optFile, background: optFile,
  }),
  async run(ctx, { eventId, logo, cover, background, hero, sections, ...values }) {
    if (contrast(values.ground, values.thread) < 4.5) throw badInput("Zemin ile yazı rengi arasındaki kontrast yetersiz (en az 4,5:1 olmalı); yazılar okunmaz.", { thread: "Zeminden daha farklı bir ton seçin." });
    const patch: Record<string, unknown> = { ...values, layout: { hero, sections } };
    const uploads = [["logoFileId", logo, 600], ["coverFileId", cover, 2000], ["backgroundFileId", background, 2000]] as const;
    // Eski görseller silinmez: aynı dosyayı kopyalanan etkinlik ya da arşiv kullanıyor olabilir.
    for (const [key, file, width] of uploads) if (file) patch[key] = (await saveUpload(ctx, file, { rule: "image", scope: "public", kind: "theme", eventId, width })).id;
    await ctx.tx.update(t.eventThemes).set(patch).where(eq(t.eventThemes.eventId, eventId));
    return { message: "Tema kaydedildi." };
  },
});

export const saveFaq = command({
  name: "faq.save", summary: "Soru-cevap ekler", access: { can: "event.manage", event: byEvent }, input: z.object({ eventId: uuid, question: text(300), answer: text(3000) }),
  async run(ctx, input) {
    const [last] = await ctx.tx.select({ p: max(t.faqs.position) }).from(t.faqs).where(eq(t.faqs.eventId, input.eventId));
    await ctx.tx.insert(t.faqs).values({ ...input, position: (last?.p ?? 0) + 1 });
    return { message: "Eklendi." };
  },
});
export const deleteFaq = command({
  name: "faq.delete", summary: "Soru-cevap siler", access: { can: "event.manage", event: byRow(t.faqs) }, input: z.object({ id: uuid }),
  async run(ctx, input) { await ctx.tx.delete(t.faqs).where(eq(t.faqs.id, input.id)); return {}; },
});

export const addMember = command({
  name: "members.add", summary: "Organizatör, eğitmen, yardımcı veya jüri atar; hesabı yoksa açar", access: { can: "event.manage", event: byEvent },
  input: z.object({ eventId: uuid, email, name: text(100, 2), role: z.enum(["organizer", "instructor", "assistant", "jury"]) }),
  async run(ctx, input) {
    const event = await getEvent(ctx.tx, input.eventId);
    const user = await ensureUser(ctx.tx, input.email, input.name);
    if (!user.isActive) throw conflict("Bu hesap pasif durumda.");
    await ctx.tx.insert(t.eventMembers).values({ eventId: event.id, userId: user.id, role: input.role })
      .onConflictDoUpdate({ target: [t.eventMembers.eventId, t.eventMembers.userId, t.eventMembers.role], set: { isActive: true, leftReason: null } });
    if (!user.passwordHash) await queueMail(ctx.tx, { template: "account", to: user.email, userId: user.id, eventId: event.id, vars: { ad: user.name }, link: await issueLink(ctx.tx, user.id, "activation") });
    await notify(ctx.tx, [user.id], { eventId: event.id, title: `${event.name} ekibine eklendiniz`, link: `/panel/${event.slug}` });
    ctx.audit({ userId: user.id, role: input.role });
    return { message: `${user.name} eklendi.` };
  },
});

export const removeMember = command({
  name: "members.remove", summary: "Görevi kaldırır (katılımcı hariç)", access: { can: "event.manage", event: byEvent },
  input: z.object({ eventId: uuid, userId: uuid, role: z.enum(["organizer", "instructor", "assistant", "jury"]) }),
  async run(ctx, input) {
    await getEvent(ctx.tx, input.eventId, true);
    if (input.role === "organizer") {
      const rows = await ctx.tx.select().from(t.eventMembers).where(and(eq(t.eventMembers.eventId, input.eventId), eq(t.eventMembers.role, "organizer"), eq(t.eventMembers.isActive, true)));
      if (rows.length <= 1) throw conflict("Etkinliğin en az bir organizatörü olmalı.");
    }
    const [row] = await ctx.tx.update(t.eventMembers).set({ isActive: false })
      .where(and(eq(t.eventMembers.eventId, input.eventId), eq(t.eventMembers.userId, input.userId), eq(t.eventMembers.role, input.role))).returning();
    if (!row) throw notFound("Üye");
    ctx.audit({ role: input.role });
    return { message: "Görev kaldırıldı." };
  },
});

export const saveField = command({
  name: "form.saveField", summary: "Başvuru formuna alan ekler ya da günceller", access: { can: "event.manage", event: byEvent },
  input: z.object({
    eventId: uuid, id: optUuid, label: text(120, 2), hint: optText(200), type: z.enum(["text", "textarea", "url", "number", "select", "checkbox"]),
    options: optText(1000), isRequired: bool, isEnabled: bool,
  }),
  async run(ctx, { id, options, ...input }) {
    const values = { ...input, options: options.split(/[\n,]/).map((s) => s.trim()).filter(Boolean) };
    if (values.type === "select" && values.options.length < 2) throw badInput("Seçim alanı için en az iki seçenek yazın.", { options: "En az iki seçenek" });
    if (id) {
      const [row] = await ctx.tx.update(t.formFields).set(values).where(and(eq(t.formFields.id, id), eq(t.formFields.eventId, input.eventId))).returning();
      if (!row) throw notFound("Alan");
    } else {
      const [last] = await ctx.tx.select({ p: max(t.formFields.position) }).from(t.formFields).where(eq(t.formFields.eventId, input.eventId));
      await ctx.tx.insert(t.formFields).values({ ...values, key: slugify(input.label).slice(0, 30), position: (last?.p ?? 0) + 1 });
    }
    return { message: "Alan kaydedildi." };
  },
});
export const deleteField = command({
  name: "form.deleteField", summary: "Başvuru formundan alan siler", access: { can: "event.manage", event: byRow(t.formFields) }, input: z.object({ id: uuid }),
  async run(ctx, input) { await ctx.tx.delete(t.formFields).where(eq(t.formFields.id, input.id)); return { message: "Alan silindi." }; },
});

export const saveCriteria = command({
  name: "criteria.save", summary: "Ölçüt kümesini kaydeder; ağırlık toplamı 100 olmalı", access: { can: "event.manage", event: byEvent },
  input: z.object({
    eventId: uuid, scope: z.enum(["application", "jury"]),
    rows: jsonOf(z.array(z.object({ id: optUuid, name: text(80, 2), hint: optText(200), weight: int(1, 100), minScore: int(0, 100), maxScore: int(1, 100) })).min(1, "En az bir ölçüt girin.").max(12)),
  }),
  async run(ctx, { eventId, scope, rows }) {
    await getEvent(ctx.tx, eventId, true);
    if (!weightsValid(rows)) throw badInput(`Ağırlıkların toplamı 100 olmalı (şu an ${rows.reduce((s, r) => s + r.weight, 0)}).`);
    if (rows.some((r) => r.maxScore <= r.minScore)) throw badInput("En yüksek puan, en düşük puandan büyük olmalı.");
    if (scope === "jury") {
      const [used] = await ctx.tx.select({ id: t.juryReviews.id }).from(t.juryReviews).innerJoin(t.games, eq(t.games.id, t.juryReviews.gameId))
        .where(and(eq(t.games.eventId, eventId), eq(t.juryReviews.status, "submitted"))).limit(1);
      if (used) throw conflict("Onaylanmış jüri değerlendirmesi varken ölçütler değiştirilemez.");
    }
    const existing = await ctx.tx.select().from(t.criteria).where(and(eq(t.criteria.eventId, eventId), eq(t.criteria.scope, scope)));
    const keep = new Set(rows.map((r) => r.id).filter(Boolean));
    if ([...keep].some((id) => !existing.some((e) => e.id === id))) throw notFound("Ölçüt");
    const gone = existing.filter((e) => !keep.has(e.id)).map((e) => e.id);
    if (gone.length) await ctx.tx.delete(t.criteria).where(inArray(t.criteria.id, gone));
    // Ad değiş tokuşunda benzersizlik kısıtına takılmamak için önce geçici ad verilir.
    for (const id of keep) await ctx.tx.update(t.criteria).set({ name: `~${id}` }).where(eq(t.criteria.id, id!));
    for (const [position, { id, ...row }] of rows.entries()) {
      if (id) await ctx.tx.update(t.criteria).set({ ...row, position }).where(eq(t.criteria.id, id));
      else await ctx.tx.insert(t.criteria).values({ ...row, eventId, scope, position });
    }
    return { message: "Ölçütler kaydedildi." };
  },
});

export const saveEmailTemplate = command({
  name: "templates.saveEmail", summary: "E-posta şablonunu etkinliğe özel değiştirir", access: { can: "event.manage", event: byEvent },
  input: z.object({ eventId: uuid, key: z.enum(Object.keys(TEMPLATES) as [TemplateKey]), subject: text(200), body: text(5000) }),
  async run(ctx, input) {
    if (TEMPLATES[input.key].body.includes("{{link}}") && !input.body.includes("{{link}}")) throw badInput("Bu şablonda {{link}} değişkeni bulunmalı; alıcı onsuz devam edemez.", { body: "{{link}} eksik" });
    await ctx.tx.delete(t.emailTemplates).where(and(eq(t.emailTemplates.eventId, input.eventId), eq(t.emailTemplates.key, input.key)));
    await ctx.tx.insert(t.emailTemplates).values(input);
    return { message: "Şablon kaydedildi." };
  },
});
export const saveCertTemplate = command({
  name: "templates.saveCertificate", summary: "Belge şablonunu değiştirir", access: { can: "certificates.manage", event: byEvent },
  input: z.object({ eventId: uuid, kind: z.enum(Object.keys(CERT_KINDS) as [CertKind]), title: text(100), body: text(1000), signatory: optText(120) }),
  async run(ctx, input) {
    await ctx.tx.insert(t.certificateTemplates).values(input).onConflictDoUpdate({ target: [t.certificateTemplates.eventId, t.certificateTemplates.kind], set: input });
    return { message: "Belge şablonu kaydedildi." };
  },
});
