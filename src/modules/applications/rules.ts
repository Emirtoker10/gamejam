export type Criterion = { id: string; weight: number; minScore: number; maxScore: number };

/** Ağırlıklar toplamı tam 100 olmalıdır; aksi halde puanlar etkinlikler arasında karşılaştırılamaz. */
export const weightsValid = (list: { weight: number }[]) => list.length > 0 && list.every((c) => c.weight > 0) && list.reduce((s, c) => s + c.weight, 0) === 100;

/** Tek değerlendiricinin 0–100 ölçeğindeki ağırlıklı puanı; eksik ölçüt varsa null. */
export function weightedScore(criteria: Criterion[], scores: { criterionId: string; score: number }[]): number | null {
  if (!criteria.length) return null;
  let total = 0;
  for (const c of criteria) {
    const s = scores.find((x) => x.criterionId === c.id);
    if (!s) return null;
    total += ((s.score - c.minScore) / (c.maxScore - c.minScore)) * c.weight;
  }
  return total;
}
