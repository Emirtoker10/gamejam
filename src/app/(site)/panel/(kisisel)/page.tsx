import type { Metadata } from "next";
import Link from "next/link";
import { Sprite } from "@/components/event/Sprite";
import { Badge, Empty, PageHead } from "@/components/ui";
import { ROLE_LABELS, roleCan } from "@/lib/permissions";
import { requireUser } from "@/lib/session";
import { myEvents } from "@/modules/identity/queries";
import { PHASES, phaseOf } from "@/modules/events/rules";
import { makeSprite } from "@/modules/teams/sprite";

export const metadata: Metadata = { title: "Etkinliklerim" };
export default async function Home() {
  const user = await requireUser(), { events, applications } = await myEvents(user.id);
  return <div className="stack loose"><PageHead title={`Merhaba, ${user.name.split(" ")[0]}`} />
    {events.length ? <ul className="list card">{events.map(({ event: e, theme, roles }) => <li key={e.id} className="row between"><div className="person"><Sprite className="avatar" sprite={makeSprite(e.slug, [theme.accent, theme.thread], theme.ground, 9)} /><div><p className="strong"><Link href={`/panel/${e.slug}`}>{e.name}</Link></p><p className="soft small">{PHASES[phaseOf(e)]}. {roles.map((r) => ROLE_LABELS[r]).join(", ")}</p></div></div>
      <div className="row">{roleCan(roles, user.isAdmin, "event.manage") && <Link className="btn ghost sm" href={`/yonetim/${e.slug}`}>Yönet</Link>}<Link className="btn sm" href={`/panel/${e.slug}`}>Etkinlik alanı</Link></div></li>)}</ul>
      : <Empty action={<Link className="btn" href="/">Etkinliklere bak</Link>}>Henüz bir etkinlikte göreviniz ya da katılımınız yok.</Empty>}
    {applications.length > 0 && <section className="stack"><h2>Başvurularım</h2><ul className="list card">{applications.map(({ event: e, status, invitation }) => <li key={e.id} className="row between"><Link href={`/basvuru/${e.slug}`} className="strong">{e.name}</Link><span className="row"><Badge value={status} />{invitation === "pending" && <Badge value="pending" text="Onayınız bekleniyor" />}</span></li>)}</ul></section>}</div>;
}
