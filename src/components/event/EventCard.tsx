import Link from "next/link";
import { fmtDate } from "@/lib/format";
import type { PublicEvent } from "@/modules/events/queries";
import { nextMilestone, PHASES, phaseOf } from "@/modules/events/rules";
import { makeSprite } from "@/modules/teams/sprite";
import { CampGround } from "./Sprite";
import { themeVars } from "./theme";

export function EventCard({ event: e }: { event: PublicEvent }) {
  const next = nextMilestone(e), phase = phaseOf(e);
  return <Link href={`/etkinlik/${e.slug}`} className="eventrow" style={themeVars(e)}>
    <span className="txt"><span className="display">{e.name}</span><span>{e.tagline}</span>
      <span className="small">{phase === "archived" ? `${fmtDate(e.jamStartsAt)}, ${e.games} oyun` : `${PHASES[phase]}${next ? `. ${next.label}: ${fmtDate(next.at)}` : ""}`}</span></span>
    <span className="art"><CampGround sprites={[makeSprite(e.slug, [e.accent, e.thread], e.ground), makeSprite(`${e.slug}2`, [e.thread, e.accent], e.ground)]} progress={progressOf(e)} /></span></Link>;
}
/** Etkinliğin ne kadar ilerlediği: kamp sahnesinde güneşin yüksekliği. */
export function progressOf(e: Parameters<typeof phaseOf>[0]) {
  return { draft: 0.12, soon: 0.12, apply: 0.28, selection: 0.4, camp: 0.52, waiting: 0.62, jam: 0.74, jury: 0.88, results: 1, archived: 1 }[phaseOf(e)];
}
