/** Alt Üst için bölüm adayları üretir: tek (ya da çok az) çözümlü ve düğüm hakkını gerçekten gerektiren haritalar. */
import "../../games/alt-ust/core.js";
const { parse, solve } = globalThis.AltUst;
let seed = Number(process.argv[2] ?? 1);
const rnd = () => ((seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) | 0), ((seed ^ (seed >>> 13)) >>> 0) / 4294967296);
const plans = [[4, 4, 2, 1, 1, 0], [5, 4, 3, 2, 1, 0], [5, 5, 3, 3, 2, 0], [5, 5, 4, 3, 3, 0], [5, 5, 3, 3, 3, 1], [6, 5, 4, 4, 4, 1], [6, 5, 5, 4, 5, 1], [6, 6, 5, 5, 7, 2], [6, 6, 6, 6, 7, 2], [7, 6, 6, 6, 11, 2]];
const out = [];
for (const [w, h, knots, moths, walls, ties] of plans) {
  let best = null; const end = Date.now() + 4500;
  while (Date.now() < end) {
    const cells = Array(w * h).fill("."), put = (c, n) => { while (n) { const i = Math.floor(rnd() * cells.length); if (cells[i] === ".") { cells[i] = c; n--; } } };
    put("S", 1); put("E", 1); put("o", knots); put("m", moths); put("#", walls);
    const map = Array.from({ length: h }, (_, y) => cells.slice(y * w, y * w + w).join("")), b = parse({ map, ties }), r = solve(b, 7, 120_000);
    if (!r.complete && r.found.length < 7 || !r.found.length || r.found.length > 6) continue;
    if (ties && r.found.some((f) => f.ties < ties)) continue;
    const len = Math.max(...r.found.map((f) => f.moves.length)), score = len * 2 - r.found.length * 3;
    if (!best || score > best.score) best = { map, ties, score, len, n: r.found.length };
  }
  out.push(best);
}
console.log(JSON.stringify(out, null, 1));
