import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { t, type Exec, type Tx } from "@/db/client";
import { can, command, type UserCtx } from "@/lib/command";
import { randomToken } from "@/lib/crypto";
import { badInput, conflict, notFound } from "@/lib/errors";
import { slugify } from "@/lib/format";
import { hexColor, optFile, optText, optUrl, optUuid, reason, text, uuid } from "@/lib/input";
import { saveUpload } from "@/lib/storage";
import { inviteReserves } from "../applications/commands";
import { byEvent, byRun, bySupport, byTask, byTeam, getEvent, jsonOf, membersOf, notify } from "../shared";
import { buildTeams } from "./rules";

/** Takım adları, kıyıdan, gökyüzünden ve hayvanlardan gelir. */
export const TEAM_NAMES = ["Martı", "Fener", "Pusula", "Kıvılcım", "Ahtapot", "Zıpkın", "Poyraz", "Lodos", "Kaplumbağa", "Yakamoz", "Kutup Yıldızı", "Meteor", "Kirpi", "Baykuş", "Ejder", "Yengeç", "Tilki", "Volkan", "Yıldırım", "Mercan"];

export async function isTeamMember(tx: Exec, teamId: string, userId: string) {
  const rows = await tx.select({ id: t.teamMembers.id }).from(t.teamMembers)
    .innerJoin(t.eventMembers, and(eq(t.eventMembers.eventId, t.teamMembers.eventId), eq(t.eventMembers.userId, t.teamMembers.userId), eq(t.eventMembers.role, "participant"), eq(t.eventMembers.isActive, true)))
    .where(and(eq(t.teamMembers.teamId, teamId), eq(t.teamMembers.userId, userId), isNull(t.teamMembers.leftAt)));
  return rows.length > 0;
}
const member = { rule: "takımın etkin üyesi", event: byTeam, check: (ctx: UserCtx, i: { teamId: string }) => isTeamMember(ctx.tx, i.teamId, ctx.user.id) } as const;
/** Takım alanını kim görebilir: üyeler, organizatörler, destek veren eğitmenler. Jüri göremez. */
export const canSeeTeam = async (tx: Exec, user: UserCtx["user"], team: { id: string; eventId: string }) =>
  (await isTeamMember(tx, team.id, user.id)) || (await can(tx, user, team.eventId, "support.handle"));

/* ── Yaratıcı girdiler ── */
export const saveInputs = command({
  name: "inputs.save", summary: "Kavram, renk ve cümle girdilerini kaydeder", access: { can: "participate", event: byEvent },
  input: z.object({ eventId: uuid, values: jsonOf(z.record(z.string(), z.array(z.string().trim().max(300)))) }),
  async run(ctx, input) {
    const event = await getEvent(ctx.tx, input.eventId);
    if (event.inputsDueAt && event.inputsDueAt < ctx.now) throw conflict("Yaratıcı girdi süresi doldu.");
    const [inTeam] = await ctx.tx.select().from(t.teamMembers).where(and(eq(t.teamMembers.eventId, event.id), eq(t.teamMembers.userId, ctx.user.id), isNull(t.teamMembers.leftAt)));
    if (inTeam) throw conflict("Takımlar oluşturulduktan sonra girdiler değiştirilemez.");
    const clean: Record<string, string[]> = {}, errors: Record<string, string> = {};
    for (const f of event.config.creative.fields) {
      const list = (input.values[f.key] ?? []).filter(Boolean);
      if (list.length !== f.count) errors[f.key] = `${f.label}: ${f.count} girdi gerekli.`;
      else if (f.type === "color" && list.some((v) => !hexColor.safeParse(v).success)) errors[f.key] = "Renk seçiciyi kullanın.";
      else if (f.type === "word" && list.some((v) => v.length > 40)) errors[f.key] = "Kavram en fazla 40 karakter olabilir.";
      else clean[f.key] = f.type === "color" ? list.map((v) => v.toLowerCase()) : list;
    }
    if (Object.keys(errors).length) throw badInput("Eksik ya da hatalı girdi var.", errors);
    await ctx.tx.insert(t.creativeInputs).values({ eventId: event.id, userId: ctx.user.id, values: clean, updatedAt: ctx.now }).onConflictDoUpdate({ target: [t.creativeInputs.eventId, t.creativeInputs.userId], set: { values: clean, updatedAt: ctx.now } });
    return { message: "Girdileriniz kaydedildi. Takımınız kurulana kadar yalnızca siz görürsünüz." };
  },
});

/* ── Takım çekilişi ── */
const activeParticipants = async (tx: Exec, eventId: string) => (await tx.select({ userId: t.eventMembers.userId, category: t.eventMembers.category }).from(t.eventMembers)
  .where(and(eq(t.eventMembers.eventId, eventId), eq(t.eventMembers.role, "participant"), eq(t.eventMembers.isActive, true)))).map((p) => ({ userId: p.userId, category: p.category! }));

export const previewTeams = command({
  name: "teams.preview", summary: "Kurala uygun rastgele takım ön izlemesi üretir", access: { can: "teams.manage", event: byEvent }, input: z.object({ eventId: uuid }),
  async run(ctx, input) {
    const event = await getEvent(ctx.tx, input.eventId, true);
    const seed = randomToken(9);
    const result = buildTeams(await activeParticipants(ctx.tx, event.id), event.config.teams, seed);
    await ctx.tx.update(t.teamRuns).set({ status: "discarded" }).where(and(eq(t.teamRuns.eventId, event.id), eq(t.teamRuns.status, "preview")));
    const [run] = await ctx.tx.insert(t.teamRuns).values({ eventId: event.id, seed, result, byId: ctx.user.id }).returning();
    ctx.audit({ seed });
    return { message: "Ön izleme hazır. Uygulanana kadar kimse görmez.", runId: run!.id };
  },
});

export const applyTeams = command({
  name: "teams.apply", summary: "Ön izlemeyi uygular; varsa önceki takımların yerine geçer", access: { can: "teams.manage", event: byRun },
  input: z.object({ runId: uuid, reason: optText(500) }),
  async run(ctx, input, { eventId }) {
    const event = await getEvent(ctx.tx, eventId, true);
    const [run] = await ctx.tx.select().from(t.teamRuns).where(eq(t.teamRuns.id, input.runId)).for("update");
    if (run!.status !== "preview") throw conflict("Bu ön izleme geçerliliğini yitirdi, yenisini oluşturun.");
    const now = (await activeParticipants(ctx.tx, eventId)).map((p) => p.userId).sort().join();
    if (now !== run!.result.flat().map((p) => p.userId).sort().join()) throw conflict("Ön izlemeden sonra katılımcı listesi değişti, yeniden oluşturun.");
    const old = await ctx.tx.select().from(t.teams).where(eq(t.teams.eventId, eventId));
    if (old.length) {
      if (input.reason.length < 5) throw badInput("Takımları yeniden oluşturmak için gerekçe yazın.", { reason: "Gerekçe gerekli." });
      const [game] = await ctx.tx.select().from(t.games).where(eq(t.games.eventId, eventId)).limit(1);
      if (game || (event.jamStartsAt && event.jamStartsAt <= ctx.now)) throw conflict("Yarışma başladıktan sonra takımlar toplu olarak yeniden oluşturulamaz.");
      await ctx.tx.delete(t.teams).where(eq(t.teams.eventId, eventId));
    }
    for (const [i, people] of run!.result.entries()) {
      const name = TEAM_NAMES[i] ?? `Takım ${i + 1}`;
      const [team] = await ctx.tx.insert(t.teams).values({ eventId, name, slug: slugify(name) }).returning();
      await ctx.tx.insert(t.teamMembers).values(people.map((p) => ({ teamId: team!.id, eventId, userId: p.userId, category: p.category })));
      await notify(ctx.tx, people.map((p) => p.userId), { eventId, title: `Takımınız: ${name}`, body: "Takım alanınız açıldı.", link: `/panel/${event.slug}/takim` });
    }
    await ctx.tx.update(t.teamRuns).set({ status: "applied", reason: input.reason }).where(eq(t.teamRuns.id, run!.id));
    ctx.audit({ seed: run!.seed, replaced: old.length, reason: input.reason });
    return { message: `${run!.result.length} takım oluşturuldu.` };
  },
});

const teamNameOf = async (tx: Exec, id: string | null) => (id ? (await tx.select({ name: t.teams.name }).from(t.teams).where(eq(t.teams.id, id)))[0]?.name ?? null : null);
async function closeMembership(tx: Tx, eventId: string, userId: string, now: Date) {
  const [old] = await tx.update(t.teamMembers).set({ leftAt: now }).where(and(eq(t.teamMembers.eventId, eventId), eq(t.teamMembers.userId, userId), isNull(t.teamMembers.leftAt))).returning();
  if (old) await tx.update(t.teamTasks).set({ assigneeId: null }).where(and(eq(t.teamTasks.teamId, old.teamId), eq(t.teamTasks.assigneeId, userId)));
  return old ?? null;
}

export const moveMember = command({
  name: "teams.move", summary: "Katılımcıyı gerekçeyle takıma ekler, taşır ya da çıkarır", access: { can: "teams.manage", event: byEvent },
  input: z.object({ eventId: uuid, userId: uuid, toTeamId: optUuid, reason }),
  async run(ctx, input) {
    const event = await getEvent(ctx.tx, input.eventId, true);
    const person = (await activeParticipants(ctx.tx, event.id)).find((p) => p.userId === input.userId);
    if (!person) throw notFound("Katılımcı");
    if (input.toTeamId && (await byTeam(ctx.tx, { teamId: input.toTeamId })) !== event.id) throw badInput("Takım bu etkinliğe ait değil.");
    const old = await closeMembership(ctx.tx, event.id, input.userId, ctx.now);
    if (old?.teamId === input.toTeamId) throw conflict("Katılımcı zaten bu takımda.");
    if (input.toTeamId) {
      await ctx.tx.insert(t.teamMembers).values({ teamId: input.toTeamId, eventId: event.id, userId: input.userId, category: person.category });
      await notify(ctx.tx, [input.userId], { eventId: event.id, title: "Takımınız değişti", link: `/panel/${event.slug}/takim` });
    }
    await ctx.tx.insert(t.teamChanges).values({ eventId: event.id, userId: input.userId, fromTeam: await teamNameOf(ctx.tx, old?.teamId ?? null), toTeam: await teamNameOf(ctx.tx, input.toTeamId), reason: input.reason, byId: ctx.user.id });
    ctx.audit({ userId: input.userId, reason: input.reason });
    return { message: "Takım değişikliği kaydedildi." };
  },
});

export const removeParticipant = command({
  name: "participants.remove", summary: "Katılımcıyı etkinlikten ayırır; takım ve etkinlik yetkileri anında biter", access: { can: "teams.manage", event: byEvent }, input: z.object({ eventId: uuid, userId: uuid, reason }),
  async run(ctx, input) {
    await getEvent(ctx.tx, input.eventId, true);
    const [m] = await ctx.tx.update(t.eventMembers).set({ isActive: false, leftReason: input.reason })
      .where(and(eq(t.eventMembers.eventId, input.eventId), eq(t.eventMembers.userId, input.userId), eq(t.eventMembers.role, "participant"), eq(t.eventMembers.isActive, true))).returning();
    if (!m) throw notFound("Katılımcı");
    const old = await closeMembership(ctx.tx, input.eventId, input.userId, ctx.now);
    if (old) await ctx.tx.insert(t.teamChanges).values({ eventId: input.eventId, userId: input.userId, fromTeam: await teamNameOf(ctx.tx, old.teamId), toTeam: null, reason: input.reason, byId: ctx.user.id });
    const apps = ctx.tx.select({ id: t.applications.id }).from(t.applications).where(and(eq(t.applications.eventId, input.eventId), eq(t.applications.userId, input.userId)));
    await ctx.tx.update(t.invitations).set({ status: "declined" }).where(inArray(t.invitations.applicationId, apps));
    const invited = await inviteReserves(ctx.tx, input.eventId, ctx.now);
    ctx.audit({ userId: input.userId, reason: input.reason, invited });
    return { message: invited ? "Katılımcı ayrıldı, sıradaki yedeğe davet gönderildi." : "Katılımcı ayrıldı." };
  },
});

/* ── Takım çalışma alanı ── */
export const updateTeam = command({
  name: "teams.update", summary: "Takım profilini düzenler", access: member, input: z.object({ teamId: uuid, name: text(60, 2), about: optText(1000), repoUrl: optUrl, logo: optFile }),
  async run(ctx, { teamId, logo, ...input }, { eventId }) {
    const logoFileId = logo ? (await saveUpload(ctx, logo, { rule: "image", scope: "public", kind: "team", eventId, width: 600, field: "logo" })).id : undefined;
    await ctx.tx.update(t.teams).set({ ...input, slug: slugify(input.name), ...(logoFileId && { logoFileId }) }).where(eq(t.teams.id, teamId));
    return { message: "Takım profili kaydedildi." };
  },
});
export const setDuty = command({
  name: "teams.setDuty", summary: "Kendi takım görevini yazar", access: member, input: z.object({ teamId: uuid, duty: optText(100) }),
  async run(ctx, input) { await ctx.tx.update(t.teamMembers).set({ duty: input.duty }).where(and(eq(t.teamMembers.teamId, input.teamId), eq(t.teamMembers.userId, ctx.user.id), isNull(t.teamMembers.leftAt))); return { message: "Göreviniz kaydedildi." }; },
});
export const addTask = command({
  name: "tasks.add", summary: "Takım görevi ekler", access: member, input: z.object({ teamId: uuid, title: text(200), assigneeId: optUuid }),
  async run(ctx, input) {
    if (input.assigneeId && !(await isTeamMember(ctx.tx, input.teamId, input.assigneeId))) throw badInput("Görev yalnızca takım üyesine verilebilir.");
    await ctx.tx.insert(t.teamTasks).values(input);
    return { message: "Görev eklendi." };
  },
});
const taskRule = { rule: "takımın etkin üyesi", event: byTask, check: async (ctx: UserCtx, i: { taskId: string }) => {
  const [task] = await ctx.tx.select().from(t.teamTasks).where(eq(t.teamTasks.id, i.taskId));
  return isTeamMember(ctx.tx, task!.teamId, ctx.user.id);
} } as const;
export const setTask = command({ name: "tasks.setStatus", summary: "Görev durumunu değiştirir", access: taskRule, log: false, input: z.object({ taskId: uuid, status: z.enum(["todo", "doing", "done"]) }), async run(ctx, i) { await ctx.tx.update(t.teamTasks).set({ status: i.status }).where(eq(t.teamTasks.id, i.taskId)); return {}; } });
export const deleteTask = command({ name: "tasks.delete", summary: "Görevi siler", access: taskRule, input: z.object({ taskId: uuid }), async run(ctx, i) { await ctx.tx.delete(t.teamTasks).where(eq(t.teamTasks.id, i.taskId)); return {}; } });

export const addDevlog = command({
  name: "devlog.add", summary: "Geliştirme günlüğüne kayıt ekler", access: member, input: z.object({ teamId: uuid, title: text(150), body: text(5000) }),
  async run(ctx, input) { await ctx.tx.insert(t.devlogs).values({ ...input, authorId: ctx.user.id }); return { message: "Devlog eklendi." }; },
});

export const createSupport = command({
  name: "support.create", summary: "Eğitmenlerden destek ister", access: member, limit: [20, 3600], input: z.object({ teamId: uuid, title: text(150), body: text(3000) }),
  async run(ctx, input, { eventId }) {
    await ctx.tx.insert(t.supportRequests).values({ ...input, createdBy: ctx.user.id });
    const event = await getEvent(ctx.tx, eventId);
    const staff = await membersOf(ctx.tx, eventId, ["instructor", "assistant", "organizer"]);
    await notify(ctx.tx, staff.map((s) => s.id), { eventId, title: `Destek talebi: ${input.title}`, link: `/panel/${event.slug}/destek` });
    return { message: "Talebiniz ekibe iletildi." };
  },
});
export const handleSupport = command({
  name: "support.handle", summary: "Destek talebini üstlenir ya da çözüldü işaretler", access: { can: "support.handle", event: bySupport }, input: z.object({ supportId: uuid, action: z.enum(["take", "resolve"]), resolution: optText(2000) }),
  async run(ctx, input, { eventId }) {
    const [row] = await ctx.tx.select().from(t.supportRequests).where(eq(t.supportRequests.id, input.supportId)).for("update");
    if (row!.status === "resolved") throw conflict("Talep zaten çözüldü.");
    if (input.action === "take") await ctx.tx.update(t.supportRequests).set({ status: "assigned", assigneeId: ctx.user.id }).where(eq(t.supportRequests.id, row!.id));
    else {
      if (!input.resolution) throw badInput("Çözümü kısaca yazın.", { resolution: "Bu alan zorunlu." });
      await ctx.tx.update(t.supportRequests).set({ status: "resolved", assigneeId: row!.assigneeId ?? ctx.user.id, resolution: input.resolution, resolvedAt: ctx.now }).where(eq(t.supportRequests.id, row!.id));
    }
    const event = await getEvent(ctx.tx, eventId);
    if (row!.createdBy) await notify(ctx.tx, [row!.createdBy], { eventId, title: input.action === "take" ? "Destek talebiniz üstlenildi" : "Destek talebiniz çözüldü", link: `/panel/${event.slug}/takim` });
    return { message: input.action === "take" ? "Talebi üstlendiniz." : "Talep çözüldü." };
  },
});
