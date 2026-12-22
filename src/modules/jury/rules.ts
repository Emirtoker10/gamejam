import { weightedScore, type Criterion } from "../applications/rules";

export type GameInput = {
  gameId: string; title: string; teamName: string; votes: number; submittedAt: number;
  reviews: { scores: { criterionId: string; score: number }[] }[];
};
export type Tie = "top_criterion" | "votes" | "earliest";

export function rankGames(criteria: Criterion[], games: GameInput[], ties: Tie[]) {
  const top = [...criteria].sort((a, b) => b.weight - a.weight)[0];
  const rows = games.map((g) => {
    const totals = g.reviews.map((r) => weightedScore(criteria, r.scores)).filter((v): v is number => v !== null);
    const byCriterion = Object.fromEntries(criteria.map((c) => {
      const s = g.reviews.flatMap((r) => r.scores.filter((x) => x.criterionId === c.id).map((x) => ((x.score - c.minScore) / (c.maxScore - c.minScore)) * 100));
      return [c.id, s.length ? round(s.reduce((a, b) => a + b, 0) / s.length) : 0];
    }));
    return {
      gameId: g.gameId, title: g.title, teamName: g.teamName, votes: g.votes, submittedAt: g.submittedAt, reviews: totals.length,
      score: totals.length ? round(totals.reduce((a, b) => a + b, 0) / totals.length) : 0, byCriterion,
    };
  });
  type Row = (typeof rows)[number];
  const compare = (a: Row, b: Row) => {
    if (a.score !== b.score) return b.score - a.score;
    for (const tie of ties) {
      const diff = tie === "votes" ? b.votes - a.votes : tie === "earliest" ? a.submittedAt - b.submittedAt
        : top ? b.byCriterion[top.id]! - a.byCriterion[top.id]! : 0;
      if (diff) return diff;
    }
    return 0;
  };
  rows.sort(compare);
  // Hiçbir kural ayıramıyorsa aynı sıra paylaşılır (1, 1, 3).
  let rank = 0;
  return rows.map((row, i) => {
    if (i === 0 || compare(rows[i - 1]!, row) !== 0) rank = i + 1;
    const { submittedAt: _omit, ...rest } = row;
    return { ...rest, rank };
  });
}
const round = (n: number) => Math.round(n * 100) / 100;
