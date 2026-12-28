/**
 * Takım karakteri: yaratıcı girdilerden (renkler + kavramlar + cümle) deterministik bir piksel oyun karakteri üretir.
 * Karakter sağ-sol simetriktir ve yalnızca takımın renklerini kullanır. Çıktı bir renk-indeks ızgarasıdır.
 */
export type Sprite = { size: number; cells: number[]; palette: string[] };

function hash32(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function prng(seed: number) {
  let s = seed || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)), ((s ^= s >>> 16) >>> 0) / 4294967296);
}

const luma = (hex: string) => [0.299, 0.587, 0.114].reduce((sum, k, i) => sum + k * parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), 0);

export function makeSprite(seedText: string, colors: string[], ground = "#12383d", size = 17): Sprite {
  const random = prng(hash32(seedText)), int = (n: number) => Math.floor(random() * n);
  const inks = [...new Set(colors.map((c) => c.toLowerCase()))].filter((c) => c !== ground.toLowerCase()).slice(0, 6);
  if (!inks.length) inks.push("#f4a62a", "#fff3df");
  const palette = [ground, ...inks];
  const mid = (size - 1) / 2, cells: number[] = Array(size * size).fill(0);
  // Yalnızca sağ yarı hesaplanır (dx: orta sütuna uzaklık), sol yarı aynalanır.
  const put = (dx: number, y: number, ink: number) => { if (dx < 0 || dx > mid || y < 0 || y >= size) return; cells[y * size + mid + dx] = ink; cells[y * size + mid - dx] = ink; };

  // 1) Renkler: gövde zeminden en iyi ayrılanlardan seçilir, diğerleri ayrıntılara dağılır.
  const order = inks.map((_, i) => i + 1).sort((a, b) => Math.abs(luma(palette[b]!) - luma(ground)) - Math.abs(luma(palette[a]!) - luma(ground)));
  const body = order[int(Math.min(3, order.length))]!, rest = order.filter((i) => i !== body), extra = () => rest.length ? rest[int(rest.length)]! : body;
  const belly = extra(), limbs = extra(), crown = extra();

  // 2) Gövde: yuvarlak, kare, sivri ya da mantar silueti
  const unit = size / 17, top = Math.round(4 * unit), bottom = size - 1 - Math.round((2 + int(2)) * unit), wide = Math.max(2, Math.round((4 + int(2)) * unit)), shape = int(4);
  const width = (y: number) => {
    const p = (y - top) / Math.max(1, bottom - top);
    if (shape === 0) return Math.round(wide * Math.sqrt(Math.max(0.12, 1 - (2 * p - 1) ** 2)));
    if (shape === 1) return y === top || y === bottom ? wide - 1 : wide;
    if (shape === 2) return Math.round(wide * (0.35 + 0.65 * p));
    return p < 0.5 ? wide : Math.max(1, wide - Math.ceil(2 * unit));
  };
  for (let y = top; y <= bottom; y++) for (let x = 0; x <= width(y); x++) put(x, y, body);

  // 3) Karın ya da şerit
  const from = top + Math.round((bottom - top) * 0.62), stripes = random() < 0.4;
  for (let y = from; y < bottom; y++) for (let x = 0; x <= width(y) - (stripes ? 0 : 2); x++) if (!stripes || (y - from) % 2 === 0) put(x, y, belly);

  // 4) Yüz: gözler ve ağız zemin rengindeki boşluklardır, her palette okunur.
  const eyeY = top + Math.max(1, Math.round((2 + int(2)) * unit)), eyeX = Math.max(1, Math.round((1 + int(2)) * unit)), tall = size > 12 && random() < 0.6;
  put(eyeX, eyeY, 0); if (tall) put(eyeX, eyeY + 1, 0);
  if (size > 12) { const mouthY = eyeY + (tall ? 3 : 2), grin = int(3); for (let x = 0; x <= grin; x++) if (x < width(mouthY)) put(x, mouthY, 0); if (grin === 2) put(2, mouthY - 1, eyeX === 2 && !tall ? body : 0); }

  // 5) Tepe: kulak, boynuz, anten ya da ibik
  const head = Math.max(1, width(top)), high = Math.max(1, Math.round((2 + int(2)) * unit)), kind = int(4);
  for (let k = 1; k <= high; k++) {
    if (kind === 0) { put(head, top - k, crown); if (k < high) put(head - 1, top - k, crown); }
    else if (kind === 1) put(head - 1 + k, top + 1 - k, crown);
    else if (kind === 2) put(1, top - k, k === high ? crown : body);
    else for (let x = 0; x <= high - k; x++) put(x, top - k, crown);
  }

  // 6) Kollar ve bacaklar
  const armY = top + Math.round((bottom - top) * 0.5), arm = width(armY) + 1, up = random() < 0.5 ? -1 : 1;
  for (let k = 0; k < Math.max(1, Math.round(3 * unit)); k++) put(arm + (k ? 1 : 0), armY + up * k, limbs);
  const leg = Math.max(1, Math.min(width(bottom), Math.round((1 + int(3)) * unit)));
  for (let y = bottom + 1; y < size; y++) put(leg, y, limbs);
  put(leg + 1, size - 1, limbs);
  return { size, cells, palette };
}
