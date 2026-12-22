/**
 * İlmek motifi: takımın yaratıcı girdilerinden (renkler + kavramlar + cümle) deterministik bir halı motifi üretir.
 * Yağcıbedir halılarındaki gibi dört yönlü simetri ve sınırlı renk kullanır. Çıktı bir renk-indeks ızgarasıdır.
 */
export type Motif = { size: number; cells: number[]; palette: string[] };

function hash32(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function prng(seed: number) {
  let s = seed || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)), ((s ^= s >>> 16) >>> 0) / 4294967296);
}

export function makeMotif(seedText: string, colors: string[], ground = "#161d3f", size = 17): Motif {
  const random = prng(hash32(seedText));
  const inks = [...new Set(colors.map((c) => c.toLowerCase()))].filter((c) => c !== ground.toLowerCase()).slice(0, 6);
  if (!inks.length) inks.push("#b3262e", "#ece7db");
  const palette = [ground, ...inks];
  const half = Math.ceil(size / 2);
  const q: number[][] = Array.from({ length: half }, () => Array(half).fill(0));
  const pick = () => 1 + Math.floor(random() * inks.length);

  // 1) Göbek: iç içe eşkenar dörtgenler (Manhattan uzaklığı), merkez q[half-1][half-1]
  const rings = Array.from({ length: half }, () => (random() < 0.62 ? pick() : 0));
  rings[0] = pick();
  const cut = 4 + Math.floor(random() * 4);
  // 2) Köşe: basamaklı kanca
  const corner = pick(), step = 1 + Math.floor(random() * 2);
  for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) {
    const dist = half - 1 - x + (half - 1 - y);
    if (dist < cut) q[y]![x] = rings[dist]!;
    else if ((x + y) % (step + 2) === 0 && Math.abs(x - y) <= cut) q[y]![x] = corner;
    else if (random() < 0.1) q[y]![x] = pick();
  }
  // 3) Köşegen simetri + kenar suyu
  for (let y = 0; y < half; y++) for (let x = 0; x < y; x++) q[y]![x] = q[x]![y]!;
  const edge = pick();
  for (let i = 0; i < half; i++) q[0]![i] = q[i]![0] = i % 2 ? edge : 0;

  const cells: number[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) cells.push(q[Math.min(y, size - 1 - y)]![Math.min(x, size - 1 - x)]!);
  return { size, cells, palette };
}
