import type { Metadata } from "next";
import Link from "next/link";
import { Action, Empty, PageHead } from "@/components/ui";
import { fmtShort } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { notificationsOf } from "@/modules/identity/queries";

export const metadata: Metadata = { title: "Bildirimler" };
export default async function Page() {
  const user = await requireUser(), rows = await notificationsOf(user.id), unread = rows.some((r) => !r.readAt);
  return <><PageHead title="Bildirimler" action={unread && <Action command="notifications.readAll" values={{}}>Tümünü okundu say</Action>} />
    {rows.length ? <ul className="list card">{rows.map((n) => <li key={n.id} className="row between top"><div><p className={n.readAt ? "" : "strong"}>{n.link ? <Link href={n.link}>{n.title}</Link> : n.title}{!n.readAt && <span className="sr"> (okunmadı)</span>}</p>{n.body && <p className="soft small pre">{n.body}</p>}</div><span className="row">{!n.readAt && <span className="badge info">Yeni</span>}<time className="soft small num">{fmtShort(n.createdAt)}</time></span></li>)}</ul> : <Empty>Bildiriminiz yok. Eğitim, duyuru ve teslim haberleri burada görünür.</Empty>}</>;
}
