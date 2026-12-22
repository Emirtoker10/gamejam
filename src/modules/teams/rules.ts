import { createHash } from "node:crypto";
import { badInput } from "@/lib/errors";

export type Person = { userId: string; category: "programmer" | "designer" };
export type TeamRules = { count: number; programmers: number; designers: number };

/** Tohumlu rastgelelik: aynı tohum aynı takımları üretir, bu yüzden çekiliş sonradan denetlenebilir. */
export function seededRandom(seed: string) {
  let state = createHash("sha256").update(seed).digest().readUInt32LE(0);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], random: () => number) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Sayılar tam tutmuyorsa eksik takım üretmek yerine neyin eksik olduğunu söyler. */
export function buildTeams(people: Person[], rules: TeamRules, seed: string): Person[][] {
  const need = { programmer: rules.count * rules.programmers, designer: rules.count * rules.designers };
  const have = { programmer: people.filter((p) => p.category === "programmer").length, designer: people.filter((p) => p.category === "designer").length };
  if (rules.programmers + rules.designers === 0) throw badInput("Takım kuralı boş takım üretiyor.");
  const problems = (["programmer", "designer"] as const).filter((c) => have[c] !== need[c])
    .map((c) => `${c === "programmer" ? "programcı" : "tasarımcı"}: gereken ${need[c]}, mevcut ${have[c]}`);
  if (problems.length) throw badInput(`Takım kuralı katılımcı sayısıyla uyuşmuyor (${problems.join("; ")}). Kuralı ya da katılımcı listesini düzeltin.`);

  const random = seededRandom(seed);
  // Sıra girdiden bağımsız olsun diye önce kimliğe göre dizilir.
  const by = (c: Person["category"]) => shuffle(people.filter((p) => p.category === c).sort((a, b) => a.userId.localeCompare(b.userId)), random);
  const programmers = by("programmer"), designers = by("designer");
  return Array.from({ length: rules.count }, () => [...programmers.splice(0, rules.programmers), ...designers.splice(0, rules.designers)]);
}
