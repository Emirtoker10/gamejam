import type { Sprite as M } from "@/modules/teams/sprite";

/** Aynı satırdaki komşu pikseller tek çizgide birleştirilir; SVG küçük kalır. */
function strokes(m: M) {
  const paths: Record<number, string> = {};
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size;) {
    const c = m.cells[y * m.size + x]!;
    let n = 1;
    while (x + n < m.size && m.cells[y * m.size + x + n] === c) n++;
    if (c) paths[c] = `${paths[c] ?? ""}M${x} ${y}.5h${n}`;
    x += n;
  }
  return Object.entries(paths).map(([c, d]) => <path key={c} d={d} stroke={m.palette[Number(c)]} strokeWidth={1.02} />);
}

export function Sprite({ sprite, title, className, ground = true }: { sprite: M; title?: string; className?: string; ground?: boolean }) {
  return (
    <svg viewBox={`0 0 ${sprite.size} ${sprite.size}`} className={className} shapeRendering="crispEdges" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {ground && <rect width={sprite.size} height={sprite.size} fill={sprite.palette[0]} />}{strokes(sprite)}
    </svg>
  );
}

/** Karakterlerin kamp alanındaki yerleri: dörde kadar tek sıra, fazlası arkaya daha küçük dizilir. */
function places(n: number) {
  const front = n > 4 ? Math.ceil(n / 2) : n, row = (count: number, size: number, feet: number) => Array.from({ length: count }, (_, i) => ({ size, x: 240 + (i - (count - 1) / 2) * (count > 1 ? Math.min(size * 1.2, 400 / count) : 0) - size / 2, y: feet - size + (i % 2) * 10 }));
  return [...row(n - front, 72, 312), ...row(front, front > 3 ? 92 : 112, 396)];
}

/**
 * Etkinliğin kamp alanı: takım karakterleri tepede toplanır, arkada güneş doğar.
 * `progress` güneşin yüksekliğidir; etkinlik ilerledikçe yükselir. Renkler etkinlik temasından (`themeVars`) gelir.
 */
export function CampGround({ sprites, progress, label }: { sprites: M[]; progress: number; label?: string }) {
  const crew = sprites.slice(0, 8), spots = places(crew.length), mix = (color: string, share: number) => ({ fill: `color-mix(in srgb, var(--${color}) ${share}%, var(--ground))` });
  const sunY = 330 - 215 * Math.min(1, Math.max(0, progress));
  return (
    <svg viewBox="0 0 480 420" preserveAspectRatio="xMidYMax slice" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect width="480" height="420" style={mix("accent", 14)} />
      <circle cx="330" cy={sunY} r="92" style={mix("accent", 34)} /><circle cx="330" cy={sunY} r="64" style={{ fill: "var(--accent)" }} />
      <path d="M0 262C70 236 120 200 190 218 250 234 300 262 360 234 410 210 450 214 480 224V420H0z" style={mix("accent", 40)} />
      <path d="M0 292C90 262 180 276 260 286 340 296 420 262 480 270V420H0z" style={mix("thread", 24)} />
      <path d="M0 372C120 340 300 338 480 362V420H0z" style={mix("thread", 8)} />
      {crew.map((m, i) => { const p = spots[i]!; return <svg key={i} x={p.x} y={p.y} width={p.size} height={p.size} viewBox={`0 0 ${m.size} ${m.size}`} shapeRendering="crispEdges">{strokes(m)}</svg>; })}
    </svg>
  );
}

/** "48" piksel rakamlarıyla: yazı tipi yüklenmeden de aynı görünür. */
export const Logo = () => <svg viewBox="0 0 11 11" shapeRendering="crispEdges" aria-hidden><rect width="11" height="11" fill="#12383d" /><path fill="#ffd37a" d="M2 3h1v2h1V3h1v5H4V6H2zM6 3h3v5H6zM7 4v1h1V4zM7 6v1h1V6z" fillRule="evenodd" /></svg>;
