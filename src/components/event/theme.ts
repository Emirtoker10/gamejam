import type { CSSProperties } from "react";
import type { FontKey } from "@/modules/events/config";
import { contrast } from "@/modules/events/color";

const FAMILY: Record<FontKey, string> = {
  gabarito: '"Gabarito Variable", "Figtree Variable", sans-serif', handjet: '"Handjet Variable", sans-serif', onest: '"Onest Variable", sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
};
/** Vurgu rengi üstündeki yazı, seçilen renge göre siyah ya da beyaz olur; organizatörün seçimi okunurluğu bozamaz. */
export const themeVars = (x: { ground: string; accent: string; thread: string; font: string }) => ({
  "--ground": x.ground, "--accent": x.accent, "--thread": x.thread, "--on-accent": contrast(x.accent, "#ffffff") >= 4.5 ? "#ffffff" : "#10131f", "--event-font": FAMILY[x.font as FontKey] ?? FAMILY.gabarito,
}) as CSSProperties;
