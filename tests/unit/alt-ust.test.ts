import { describe, expect, it } from "vitest";
import "../../games/alt-ust/core.js";
import "../../games/alt-ust/levels.js";

type State = { won: boolean; dead: boolean; got: number; tops: boolean[]; ties: number };
type Board = { ties: number; knots: number };
const g = globalThis as unknown as { ALT_UST_LEVELS: { name: string; map: string[]; ties?: number }[]; AltUst: {
  parse: (l: object) => Board; begin: (b: Board) => State; toggleTie: (s: State) => State; step: (b: Board, s: State, d: string) => { state?: State; blocked?: string };
  solve: (b: Board, cap: number, budget?: number) => { found: { moves: [string, boolean][]; ties: number }[] } } };
const { parse, begin, step, solve, toggleTie } = g.AltUst;

describe("Alt Üst bölümleri", () => {
  it.each(g.ALT_UST_LEVELS.map((l) => [l.name, l] as const))("%s çözülebilir ve çözüm oyun kurallarıyla kazanır", (_n, level) => {
    const b = parse(level), { found } = solve(b, 1);
    expect(found).toHaveLength(1);
    let s = begin(b);
    for (const [dir, tie] of found[0]!.moves) { if (tie) s = toggleTie(s); s = step(b, s, dir).state!; expect(s.dead).toBe(false); }
    expect(s.won).toBe(true); expect(s.got).toBe(b.knots);
  });
  it("düğüm hakkı verilen bölümler düğümsüz çözülemez", () => {
    for (const l of g.ALT_UST_LEVELS.filter((x) => x.ties)) expect(solve(parse({ ...l, ties: l.ties! - 1 }), 1).found, l.name).toHaveLength(0);
  });
  it("güveye üstten basmak kaybettirir, altından geçmek kaybettirmez", () => {
    expect(step(parse({ map: ["Sm.E"] }), begin(parse({ map: ["Sm.E"] })), "right").state!.dead).toBe(false);
    const b = parse({ map: ["Sm.E"], ties: 1 }); expect(step(b, toggleTie(begin(b)), "right").state!.dead).toBe(true);
  });
  it("ip kendi üstünden geçemez, ilmekler bitmeden çıkılamaz", () => {
    const b = parse({ map: ["S..", "o.E"] }), s = step(b, begin(b), "right").state!;
    expect(step(b, s, "left").blocked).toBe("crossed"); expect(step(b, step(b, s, "right").state!, "down").blocked).toBe("knots");
  });
});
