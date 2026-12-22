import type { Motif as M } from "@/modules/teams/motif";
import { makeMotif } from "@/modules/teams/motif";

/** Aynı satırdaki komşu ilmekler tek çizgide birleştirilir; SVG küçük kalır. */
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

export function Motif({ motif, title, className, ground = true }: { motif: M; title?: string; className?: string; ground?: boolean }) {
  return (
    <svg viewBox={`0 0 ${motif.size} ${motif.size}`} className={className} shapeRendering="crispEdges" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {ground && <rect width={motif.size} height={motif.size} fill={motif.palette[0]} />}{strokes(motif)}
    </svg>
  );
}

type RugProps = { motifs: M[]; cols: number; rows: number; progress: number; ground: string; thread: string; label?: string; animate?: boolean };

/**
 * Tezgâhtaki halı: `progress` kadar satır dokunmuştur, üstte çözgü ipleri açıkta durur.
 * Halıcılıktaki gibi aşağıdan yukarı dokunur. Etkinlik ilerledikçe halı büyür.
 */
export function Rug({ motifs, cols, rows, progress, ground, thread, label, animate = true }: RugProps) {
  const s = motifs[0]?.size ?? 17, gap = 1, cell = s + gap, w = cols * cell + 5, h = rows * cell + 5;
  const edge = Math.round(h * (1 - Math.min(1, Math.max(0, progress))));
  const key = motifs.map((m) => m.cells.join("")).join("").length + w * h + edge;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        {motifs.map((m, i) => <g key={i} id={`m${key}-${i}`}>{strokes(m)}</g>)}
        <clipPath id={`c${key}`}><rect y={edge} width={w} height={h - edge} /></clipPath>
      </defs>
      {edge > 0 && <path d={Array.from({ length: Math.ceil(w / 2) }, (_, i) => `M${i * 2 + 0.5} 0v${edge + 1}`).join("")} stroke={thread} strokeWidth={0.18} opacity={0.55} />}
      <g clipPath={`url(#c${key})`}>
        <g className={animate ? "woven" : undefined}>
          <rect width={w} height={h} fill={ground} />
          <path d={`M1 1h${w - 2}v${h - 2}h${2 - w}z`} fill="none" stroke={motifs[0]?.palette[1] ?? thread} strokeWidth={1} transform="translate(.5 .5)" />
          {Array.from({ length: cols * rows }, (_, i) => <use key={i} href={`#m${key}-${(i + Math.floor(i / cols)) % motifs.length}`} x={3 + (i % cols) * cell} y={3 + Math.floor(i / cols) * cell} />)}
        </g>
      </g>
      {edge > 0 && edge < h && <path d={`M0 ${edge}.4h${w}`} stroke={thread} strokeWidth={0.9} />}
    </svg>
  );
}

export const Logo = () => <Motif motif={makeMotif("ilmek-2", ["#b3262e", "#ece7db"], "#161d3f", 9)} />;
