import Link from "next/link";
import { fmtDate } from "@/lib/format";
import type { PublicEvent } from "@/modules/events/queries";
import { nextMilestone, PHASES, phaseOf } from "@/modules/events/rules";
import { makeMotif } from "@/modules/teams/motif";
import { Rug } from "./Motif";
import { themeVars } from "./theme";

export function EventCard({ event: e }: { event: PublicEvent }) {
  const next = nextMilestone(e), phase = phaseOf(e);
  return <Link href={`/etkinlik/${e.slug}`} className="eventrow" style={themeVars(e)}>
    <span className="txt"><span className="display">{e.name}</span><span>{e.tagline}</span>
      <span className="small">{phase === "archived" ? `${fmtDate(e.jamStartsAt)}, ${e.games} oyun` : `${PHASES[phase]}${next ? `. ${next.label}: ${fmtDate(next.at)}` : ""}`}</span></span>
    <span className="art"><Rug motifs={[makeMotif(e.slug, [e.accent, e.thread], e.ground), makeMotif(`${e.slug}2`, [e.thread, e.accent], e.ground)]} cols={3} rows={3} progress={progressOf(e)} ground={e.ground} thread={e.thread} animate={false} /></span></Link>;
}
/** Halının dokunan kısmı: geçen aşama sayısı. */
export function progressOf(e: Parameters<typeof phaseOf>[0]) {
  return { draft: 0.12, soon: 0.12, apply: 0.28, selection: 0.4, camp: 0.52, waiting: 0.62, jam: 0.74, jury: 0.88, results: 1, archived: 1 }[phaseOf(e)];
}
