import { and, asc, count, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { gather, t, type Exec, type Tx } from "@/db/client";
import { command } from "@/lib/command";
import { isStudentEmail } from "@/lib/env";
import { badInput, conflict, forbidden, notFound } from "@/lib/errors";
import { bool, int, optText, optUuid, reason, text, uuid } from "@/lib/input";
import { hit } from "@/lib/rate-limit";
import { weightsValid } from "../applications/rules";
import { deadlineFor, juryVersions } from "../jam/commands";
import { byAward, byEvent, byGame, byReview, getEvent, jsonOf, notify } from "../shared";
import { rankGames } from "./rules";

export const juryCriteria = (tx: Exec, eventId: string) => tx.select().from(t.criteria).where(and(eq(t.criteria.eventId, eventId), eq(t.criteria.scope, "jury"))).orderBy(asc(t.criteria.position));

/** Değerlendirme daima oturumdaki jüriye yazılır; istemci jüri kimliği gönderemez. */
export const saveReview = command({
  name: "reviews.save", summary: "Kendi değerlendirmesini taslak kaydeder ya da onaylar", access: { can: "jury.score", event: byGame },
  input: z.object({ gameId: uuid, scores: jsonOf(z.record(uuid, z.coerce.number().int())), feedback: optText(5000), submit: bool }),
  async run(ctx, input, { eventId }) {
    const event = await getEvent(ctx.tx, eventId);
    const [game] = await ctx.tx.select().from(t.games).innerJoin(t.teams, eq(t.teams.id, t.games.teamId)).where(eq(t.games.id, input.gameId));
    const end = deadlineFor(event, game!.teams);
    if (!end || end > ctx.now) throw conflict("Teslim süresi dolmadan değerlendirme yapılamaz.");
    if (event.juryDueAt && event.juryDueAt < ctx.now) throw conflict("Jüri değerlendirme süresi doldu.");
    if (!(await juryVersions(ctx.tx, [input.gameId])).size) throw conflict("Bu oyunun teslim edilmiş sürümü yok.");
    const [own] = await ctx.tx.select().from(t.teamMembers).where(and(eq(t.teamMembers.teamId, game!.teams.id), eq(t.teamMembers.userId, ctx.user.id)));
    if (own) throw forbidden("Üyesi olduğunuz takımın oyununu değerlendiremezsiniz.");

    const criteria = await juryCriteria(ctx.tx, eventId);
    for (const [id, value] of Object.entries(input.scores)) {
      const c = criteria.find((x) => x.id === id);
      if (!c) throw notFound("Ölçüt");
      if (value < c.minScore || value > c.maxScore) throw badInput(`${c.name}: ${c.minScore}–${c.maxScore} arası puan verin.`);
    }
    if (input.submit) {
      if (criteria.some((c) => input.scores[c.id] === undefined)) throw badInput("Onaylamak için tüm ölçütleri puanlayın.");
      if (input.feedback.length < 10) throw badInput("Takıma kısa bir geri bildirim yazın.", { feedback: "En az 10 karakter." });
    }
    await ctx.tx.insert(t.juryReviews).values({ gameId: input.gameId, jurorId: ctx.user.id }).onConflictDoNothing();
    const [review] = await ctx.tx.select().from(t.juryReviews).where(and(eq(t.juryReviews.gameId, input.gameId), eq(t.juryReviews.jurorId, ctx.user.id))).for("update");
    if (review!.status === "submitted") throw conflict("Onayladığınız değerlendirme değiştirilemez.");
    await ctx.tx.delete(t.juryScores).where(eq(t.juryScores.reviewId, review!.id));
    const rows = Object.entries(input.scores).map(([criterionId, score]) => ({ reviewId: review!.id, criterionId, score }));
    if (rows.length) await ctx.tx.insert(t.juryScores).values(rows);
    await ctx.tx.update(t.juryReviews).set({ feedback: input.feedback, updatedAt: ctx.now, ...(input.submit && { status: "submitted" as const, submittedAt: ctx.now }) }).where(eq(t.juryReviews.id, review!.id));
    return { message: input.submit ? "Değerlendirmeniz onaylandı." : "Taslak kaydedildi." };
  },
});

export const reopenReview = command({
  name: "reviews.reopen", summary: "Onaylı değerlendirmeyi gerekçeyle jüriye geri açar", access: { can: "results.manage", event: byReview }, input: z.object({ reviewId: uuid, reason }),
  async run(ctx, input, { eventId }) {
    const [done] = await ctx.tx.select().from(t.results).where(eq(t.results.eventId, eventId));
    if (done?.announcedAt) throw conflict("Sonuçlar açıklandıktan sonra değerlendirme açılamaz.");
    const [r] = await ctx.tx.update(t.juryReviews).set({ status: "draft", submittedAt: null }).where(eq(t.juryReviews.id, input.reviewId)).returning();
    await notify(ctx.tx, [r!.jurorId], { eventId, title: "Bir değerlendirmeniz yeniden açıldı", body: input.reason });
    ctx.audit({ reason: input.reason, jurorId: r!.jurorId });
    return { message: "Değerlendirme yeniden açıldı." };
  },
});

/* ── Sonuç ve ödül ── */
export async function computeRanking(tx: Exec, eventId: string) {
  const event = await getEvent(tx, eventId);
  const criteria = await juryCriteria(tx, eventId);
  const games = await tx.select({ id: t.games.id, title: t.games.title, team: t.teams.name }).from(t.games).innerJoin(t.teams, eq(t.teams.id, t.games.teamId)).where(eq(t.games.eventId, eventId));
  const versions = await juryVersions(tx, games.map((g) => g.id));
  const ids = [...versions.keys()];
  if (!ids.length) return { ranking: [], criteria, missing: [] as string[] };
  const [reviews, votes] = await gather(tx, [
    tx.select({ id: t.juryReviews.id, gameId: t.juryReviews.gameId, criterionId: t.juryScores.criterionId, score: t.juryScores.score }).from(t.juryReviews).innerJoin(t.juryScores, eq(t.juryScores.reviewId, t.juryReviews.id))
      .where(and(inArray(t.juryReviews.gameId, ids), eq(t.juryReviews.status, "submitted"))),
    tx.select({ gameId: t.votes.gameId, n: count() }).from(t.votes).where(eq(t.votes.eventId, eventId)).groupBy(t.votes.gameId),
  ]);
  const input = games.filter((g) => versions.has(g.id)).map((g) => {
    const mine = reviews.filter((r) => r.gameId === g.id);
    return {
      gameId: g.id, title: g.title, teamName: g.team, votes: votes.find((v) => v.gameId === g.id)?.n ?? 0, submittedAt: +versions.get(g.id)!.submittedAt,
      reviews: [...new Set(mine.map((r) => r.id))].map((id) => ({ scores: mine.filter((r) => r.id === id) })),
    };
  });
  const ranking = rankGames(criteria, input, event.config.jury.tieBreakers);
  return { ranking, criteria, missing: ranking.filter((r) => r.reviews < event.config.jury.minReviews).map((r) => r.title) };
}

export const finalizeResults = command({
  name: "results.finalize", summary: "Nihai sıralamayı ve otomatik ödülleri hesaplar", access: { can: "results.manage", event: byEvent }, input: z.object({ eventId: uuid }),
  async run(ctx, { eventId }) {
    const event = await getEvent(ctx.tx, eventId, true);
    const [done] = await ctx.tx.select().from(t.results).where(eq(t.results.eventId, eventId));
    if (done?.announcedAt) throw conflict("Sonuçlar açıklandı, yeniden hesaplanamaz.");
    if (event.config.voting.enabled && event.votingClosesAt && event.votingClosesAt > ctx.now) throw conflict("Halk oylaması bitmeden sonuç kesinleştirilemez.");
    const { ranking, criteria, missing } = await computeRanking(ctx.tx, eventId);
    if (!ranking.length) throw conflict("Değerlendirilecek oyun yok.");
    if (!weightsValid(criteria)) throw badInput("Jüri ölçütlerinin ağırlık toplamı 100 değil.");
    if (missing.length) throw conflict(`Eksik jüri değerlendirmesi var: ${missing.join(", ")} (en az ${event.config.jury.minReviews}).`);
    await ctx.tx.insert(t.results).values({ eventId, ranking, finalizedBy: ctx.user.id }).onConflictDoUpdate({ target: t.results.eventId, set: { ranking, finalizedBy: ctx.user.id, finalizedAt: ctx.now } });
    const awards = await ctx.tx.select().from(t.awards).where(eq(t.awards.eventId, eventId));
    for (const a of awards) {
      if (a.basis === "manual") continue;
      const best = (key: (r: (typeof ranking)[number]) => number) => [...ranking].sort((x, y) => key(y) - key(x) || x.rank - y.rank)[0];
      const winner = a.basis === "overall" ? ranking.filter((r) => r.rank === a.rank)[0] : a.basis === "public" ? best((r) => r.votes) : a.criterionId ? best((r) => r.byCriterion[a.criterionId!] ?? 0) : undefined;
      const valid = a.basis === "public" && !winner?.votes ? null : winner?.gameId ?? null;
      await ctx.tx.update(t.awards).set({ winnerGameId: valid }).where(eq(t.awards.id, a.id));
    }
    return { message: "Sonuçlar kesinleşti. Planlanan tarihte otomatik açıklanır." };
  },
});

/** Zamanlayıcı ve "şimdi açıkla" ortak yolu. */
export async function announceResults(tx: Tx, eventId: string, now: Date) {
  const [row] = await tx.update(t.results).set({ announcedAt: now }).where(eq(t.results.eventId, eventId)).returning();
  if (!row) return false;
  const event = await getEvent(tx, eventId);
  const people = await tx.select({ id: t.eventMembers.userId }).from(t.eventMembers).where(and(eq(t.eventMembers.eventId, eventId), eq(t.eventMembers.isActive, true)));
  await notify(tx, people.map((p) => p.id), { eventId, title: `${event.name} sonuçları açıklandı`, link: `/etkinlik/${event.slug}#sonuclar`, dedupeKey: `results:${eventId}` });
  return true;
}

export const saveAward = command({
  name: "awards.save", summary: "Ödül kategorisi ekler", access: { can: "results.manage", event: byEvent },
  input: z.object({ eventId: uuid, name: text(100), prize: optText(200), basis: z.enum(["overall", "criterion", "public", "manual"]), rank: int(1, 50).default(1), criterionId: optUuid }),
  async run(ctx, input) {
    if (input.basis === "criterion" && !(await juryCriteria(ctx.tx, input.eventId)).some((c) => c.id === input.criterionId)) throw badInput("Ödülün bağlı olduğu ölçütü seçin.", { criterionId: "Ölçüt seçin." });
    const [n] = await ctx.tx.select({ n: count() }).from(t.awards).where(eq(t.awards.eventId, input.eventId));
    await ctx.tx.insert(t.awards).values({ ...input, position: n!.n + 1 });
    return { message: "Ödül eklendi." };
  },
});
export const deleteAward = command({ name: "awards.delete", summary: "Ödülü siler", access: { can: "results.manage", event: byAward }, input: z.object({ awardId: uuid }), async run(ctx, i) { await ctx.tx.delete(t.awards).where(eq(t.awards.id, i.awardId)); return {}; } });
export const setWinner = command({
  name: "awards.setWinner", summary: "Elle verilen ödülün kazananını seçer", access: { can: "results.manage", event: byAward }, input: z.object({ awardId: uuid, gameId: optUuid }),
  async run(ctx, input, { eventId }) {
    if (input.gameId && (await byGame(ctx.tx, { gameId: input.gameId })) !== eventId) throw badInput("Oyun bu etkinliğe ait değil.");
    const [a] = await ctx.tx.update(t.awards).set({ winnerGameId: input.gameId }).where(and(eq(t.awards.id, input.awardId), eq(t.awards.basis, "manual"))).returning();
    if (!a) throw conflict("Yalnızca elle belirlenen ödüllerin kazananı seçilebilir.");
    return { message: "Kazanan kaydedildi." };
  },
});

/* ── Halkın favorisi ── */
export const castVote = command({
  name: "votes.cast", summary: "Halkın favorisi oyu (hesap başına bir)", access: "user", limit: [20, 3600], input: z.object({ gameId: uuid }),
  async run(ctx, input) {
    const eventId = await byGame(ctx.tx, input);
    const event = await getEvent(ctx.tx, eventId);
    if (event.status !== "published" || !event.config.voting.enabled || !event.votingOpensAt || !event.votingClosesAt || event.votingOpensAt > ctx.now || event.votingClosesAt < ctx.now) throw conflict("Oylama şu an açık değil.");
    const [game] = await ctx.tx.select().from(t.games).where(and(eq(t.games.id, input.gameId), eq(t.games.status, "published")));
    if (!game) throw notFound("Oyun");
    const [me] = await ctx.tx.select().from(t.users).where(and(eq(t.users.id, ctx.user.id), isNotNull(t.users.emailVerifiedAt)));
    if (!me) throw forbidden("Oy vermek için e-postanızı doğrulayın.");
    if (event.config.voting.studentsOnly && !isStudentEmail(me.email)) throw forbidden("Bu oylama yalnızca üniversite e-postasına açık.");
    const [own] = await ctx.tx.select().from(t.teamMembers).where(and(eq(t.teamMembers.teamId, game.teamId), eq(t.teamMembers.userId, me.id)));
    if (own) throw forbidden("Kendi takımınıza oy veremezsiniz.");
    if (ctx.ip !== "direct" && ctx.ip !== "local") await hit("vote-ip", `${eventId}:${ctx.ip}`, 30, 86_400);
    await ctx.tx.insert(t.votes).values({ eventId, userId: me.id, gameId: game.id });
    return { message: `Oyunuz ${game.title} için sayıldı.` };
  },
});
