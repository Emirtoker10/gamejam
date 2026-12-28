import { and, count, eq, inArray, max } from "drizzle-orm";
import { z } from "zod";
import { gather, t, type Exec, type Tx } from "@/db/client";
import { command, type UserCtx } from "@/lib/command";
import { badInput, conflict, notFound } from "@/lib/errors";
import { fmtDateTime } from "@/lib/format";
import { bool, dateTime, optFile, optText, optUrl, optUuid, reason, text, uuid } from "@/lib/input";
import { readStored } from "@/lib/blob";
import { saveUpload } from "@/lib/storage";
import { byEvent, byGame, byTeam, byVersion, enqueue, getEvent, membersOf, notify } from "../shared";
import { isTeamMember } from "../teams/commands";
import { inspectZip } from "./archive-file";

type EventRow = typeof t.events.$inferSelect;
type TeamRow = typeof t.teams.$inferSelect;
export const deadlineFor = (event: Pick<EventRow, "jamEndsAt">, team: Pick<TeamRow, "extendedUntil">) =>
  (team.extendedUntil && (!event.jamEndsAt || team.extendedUntil > event.jamEndsAt) ? team.extendedUntil : event.jamEndsAt);

function assertOpen(event: EventRow, team: TeamRow, now: Date) {
  if (!event.jamStartsAt || event.jamStartsAt > now) throw conflict("Yarışma henüz başlamadı.");
  const end = deadlineFor(event, team);
  if (!end || end < now) throw conflict(`Teslim süresi ${fmtDateTime(end)} tarihinde doldu.`);
}

/* ── Yarışma teması ── */
export const setJamTheme = command({
  name: "jam.setTheme", summary: "Yarışma temasını ve otomatik açıklanma zamanını belirler", access: { can: "jam.manage", event: byEvent },
  input: z.object({ eventId: uuid, jamTheme: text(200), jamThemeNote: optText(2000), revealAt: dateTime }),
  async run(ctx, input) {
    const [old] = await ctx.tx.select().from(t.eventSecrets).where(eq(t.eventSecrets.eventId, input.eventId)).for("update");
    if (old && old.revealAt <= ctx.now) throw conflict("Açıklanmış tema değiştirilemez.");
    await ctx.tx.insert(t.eventSecrets).values(input).onConflictDoUpdate({ target: t.eventSecrets.eventId, set: input });
    // Tema metni bilerek olay kaydına yazılmaz: kayıtları okuyabilen herkes temayı öğrenirdi.
    ctx.audit({ revealAt: input.revealAt.toISOString() });
    return { message: `Tema ${fmtDateTime(input.revealAt)} tarihinde otomatik açıklanacak.` };
  },
});

/** Temanın okunabildiği TEK yer. Zamanından önce yalnızca etkinliği yöneten (`manager`) görür. */
export async function readJamTheme(tx: Exec, eventId: string, opts: { manager?: boolean; now?: Date } = {}) {
  const [s] = await tx.select().from(t.eventSecrets).where(eq(t.eventSecrets.eventId, eventId));
  if (!s) return { state: "unset" as const };
  const revealed = s.revealAt <= (opts.now ?? new Date());
  if (!revealed && !opts.manager) return { state: "hidden" as const, revealAt: s.revealAt };
  return { state: revealed ? "revealed" as const : "preview" as const, revealAt: s.revealAt, theme: s.jamTheme, note: s.jamThemeNote };
}

export const extend = command({
  name: "jam.extend", summary: "Tüm etkinlik ya da tek takım için gerekçeli süre uzatır", access: { can: "jam.manage", event: byEvent },
  input: z.object({ eventId: uuid, teamId: optUuid, newEnd: dateTime, reason }),
  async run(ctx, input) {
    const event = await getEvent(ctx.tx, input.eventId, true);
    if (event.resultsAt && input.newEnd >= event.resultsAt) throw badInput("Yeni bitiş, sonuç açıklama tarihinden önce olmalı.", { newEnd: "Daha erken bir tarih seçin." });
    let oldEnd = event.jamEndsAt;
    if (input.teamId) {
      const [team] = await ctx.tx.select().from(t.teams).where(and(eq(t.teams.id, input.teamId), eq(t.teams.eventId, event.id)));
      if (!team) throw notFound("Takım");
      oldEnd = deadlineFor(event, team);
    }
    if (!oldEnd || input.newEnd <= oldEnd) throw badInput("Yeni bitiş, mevcut bitişten sonra olmalı.", { newEnd: `Mevcut: ${fmtDateTime(oldEnd)}` });
    if (input.teamId) await ctx.tx.update(t.teams).set({ extendedUntil: input.newEnd }).where(eq(t.teams.id, input.teamId));
    else await ctx.tx.update(t.events).set({ jamEndsAt: input.newEnd, ...(event.juryDueAt && event.juryDueAt < input.newEnd && { juryDueAt: input.newEnd }) }).where(eq(t.events.id, event.id));
    await ctx.tx.insert(t.deadlineChanges).values({ eventId: event.id, teamId: input.teamId, oldEnd, newEnd: input.newEnd, reason: input.reason, byId: ctx.user.id });
    const people = input.teamId ? (await ctx.tx.select({ id: t.teamMembers.userId }).from(t.teamMembers).where(eq(t.teamMembers.teamId, input.teamId))) : await membersOf(ctx.tx, event.id, ["participant"]);
    await notify(ctx.tx, people.map((p) => p.id), { eventId: event.id, title: "Teslim süresi uzatıldı", body: `Yeni son tarih: ${fmtDateTime(input.newEnd)}`, link: `/panel/${event.slug}/takim` });
    ctx.audit({ teamId: input.teamId, newEnd: input.newEnd.toISOString(), reason: input.reason });
    return { message: "Süre uzatıldı ve takımlara bildirildi." };
  },
});

/* ── Oyun kaydı ve sürümler ── */
const member = { rule: "takımın etkin üyesi", event: byTeam, check: (ctx: UserCtx, i: { teamId: string }) => isTeamMember(ctx.tx, i.teamId, ctx.user.id) } as const;
const lockTeam = async (tx: Tx, teamId: string) => (await tx.select().from(t.teams).where(eq(t.teams.id, teamId)).for("update"))[0]!;

export const saveGame = command({
  name: "games.save", summary: "Oyun künyesini kaydeder (son tarihe kadar)", access: member, maxBodyMb: 60,
  input: z.object({
    teamId: uuid, title: text(100, 2), description: optText(5000), genre: optText(80), engine: optText(80), technologies: optText(300), instructions: optText(3000),
    videoUrl: optUrl, sourceUrl: optUrl, downloadUrl: optUrl, cover: optFile, shot1: optFile, shot2: optFile, shot3: optFile, shot4: optFile,
  }),
  async run(ctx, { teamId, cover, shot1, shot2, shot3, shot4, ...values }, { eventId }) {
    const event = await getEvent(ctx.tx, eventId);
    const team = await lockTeam(ctx.tx, teamId);
    assertOpen(event, team, ctx.now);
    const coverFileId = cover ? (await saveUpload(ctx, cover, { rule: "image", scope: "public", kind: "game-cover", eventId, width: 1280, field: "cover" })).id : undefined;
    const [game] = await ctx.tx.insert(t.games).values({ ...values, teamId, eventId, slug: team.slug, coverFileId })
      .onConflictDoUpdate({ target: t.games.teamId, set: { ...values, ...(coverFileId && { coverFileId }) } }).returning();
    const shots = [shot1, shot2, shot3, shot4].filter((f): f is File => f !== null);
    if (shots.length) {
      await ctx.tx.delete(t.gameScreenshots).where(eq(t.gameScreenshots.gameId, game!.id));
      for (const f of shots) await ctx.tx.insert(t.gameScreenshots).values({ gameId: game!.id, fileId: (await saveUpload(ctx, f, { rule: "image", scope: "public", kind: "game-shot", eventId, width: 1600 })).id });
    }
    return { message: "Oyun künyesi kaydedildi." };
  },
});

export const submitVersion = command({
  name: "games.submitVersion", summary: "Yeni sürüm teslim eder (ZIP ya da indirme bağlantısı)", access: member, maxBodyMb: 105,
  input: z.object({ teamId: uuid, file: optFile, downloadUrl: optUrl, notes: optText(1000) }),
  async run(ctx, input, { eventId }) {
    const event = await getEvent(ctx.tx, eventId);
    // Takım satırı kilitlenir: eş zamanlı iki teslim ardışık sürüm numarası alır.
    const team = await lockTeam(ctx.tx, input.teamId);
    assertOpen(event, team, ctx.now);
    if (!input.file && !input.downloadUrl) throw badInput("ZIP dosyası yükleyin ya da indirme bağlantısı girin.", { file: "Dosya veya bağlantı gerekli." });
    const [game] = await ctx.tx.select().from(t.games).where(eq(t.games.teamId, team.id));
    if (!game) throw conflict("Önce oyun künyesini kaydedin.");
    let fileId: string | null = null, playable: string | null = null;
    if (input.file) {
      const saved = await saveUpload(ctx, input.file, { rule: "game", scope: "private", kind: "game", eventId, field: "file" });
      playable = (await inspectZip(await readStored(saved.storageKey, ctx.tx))).playableRoot;
      fileId = saved.id;
    }
    const [last] = await ctx.tx.select({ n: max(t.gameVersions.number) }).from(t.gameVersions).where(eq(t.gameVersions.gameId, game.id));
    const number = (last?.n ?? 0) + 1;
    const [version] = await ctx.tx.insert(t.gameVersions).values({ gameId: game.id, number, fileId, downloadUrl: input.downloadUrl, notes: input.notes, submittedBy: ctx.user.id, submittedAt: ctx.now }).returning();
    if (game.status === "draft") await ctx.tx.update(t.games).set({ status: "submitted" }).where(eq(t.games.id, game.id));
    if (playable !== null) await enqueue(ctx.tx, "game.extract", { versionId: version!.id, root: playable });
    ctx.audit({ number });
    return { message: `Sürüm ${number} teslim edildi.${playable !== null ? " HTML5 paketi birazdan tarayıcıda oynanabilir olacak." : ""}`, versionId: version!.id, number };
  },
});

export const finalizeVersion = command({
  name: "games.finalize", summary: "Jüriye gidecek sürümü seçer",
  access: { rule: "takımın etkin üyesi", event: byVersion, check: async (ctx, i) => {
    const [v] = await ctx.tx.select({ teamId: t.games.teamId }).from(t.gameVersions).innerJoin(t.games, eq(t.games.id, t.gameVersions.gameId)).where(eq(t.gameVersions.id, i.versionId));
    return isTeamMember(ctx.tx, v!.teamId, ctx.user.id);
  } },
  input: z.object({ versionId: uuid }),
  async run(ctx, input, { eventId }) {
    const [v] = await ctx.tx.select().from(t.gameVersions).where(eq(t.gameVersions.id, input.versionId));
    const [game] = await ctx.tx.select().from(t.games).where(eq(t.games.id, v!.gameId));
    assertOpen(await getEvent(ctx.tx, eventId), await lockTeam(ctx.tx, game!.teamId), ctx.now);
    await ctx.tx.update(t.games).set({ finalVersionId: v!.id }).where(eq(t.games.id, game!.id));
    return { message: `Jüri sürüm ${v!.number}’i değerlendirecek.` };
  },
});

export const publishGame = command({
  name: "games.publish", summary: "Oyunu genel sayfada yayınlar ya da yayından kaldırır", access: { can: "jam.manage", event: byGame }, input: z.object({ gameId: uuid, publish: bool }),
  async run(ctx, input) {
    const [n] = await ctx.tx.select({ n: count() }).from(t.gameVersions).where(eq(t.gameVersions.gameId, input.gameId));
    if (!n!.n) throw conflict("Teslim edilmiş sürümü olmayan oyun yayınlanamaz.");
    await ctx.tx.update(t.games).set(input.publish ? { status: "published", publishedAt: ctx.now } : { status: "submitted", publishedAt: null }).where(eq(t.games.id, input.gameId));
    return { message: input.publish ? "Oyun yayında." : "Oyun yayından kaldırıldı." };
  },
});

/** Jüriye sunulan sürüm: takımın seçtiği, seçilmediyse son teslim edilen. */
export async function juryVersions(tx: Exec, gameIds: string[]) {
  if (!gameIds.length) return new Map<string, typeof t.gameVersions.$inferSelect>();
  const [versions, games] = await gather(tx, [
    tx.select().from(t.gameVersions).where(inArray(t.gameVersions.gameId, gameIds)).orderBy(t.gameVersions.number),
    tx.select({ id: t.games.id, finalId: t.games.finalVersionId }).from(t.games).where(inArray(t.games.id, gameIds)),
  ]);
  const map = new Map<string, typeof t.gameVersions.$inferSelect>();
  for (const v of versions) if (!(map.get(v.gameId)?.id === games.find((g) => g.id === v.gameId)?.finalId && map.has(v.gameId))) map.set(v.gameId, v);
  return map;
}
