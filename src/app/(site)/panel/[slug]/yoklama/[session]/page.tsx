import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { SessionView } from "@/components/panel/SessionView";
import { PageHead } from "@/components/ui";
import { db, t } from "@/db/client";
import { fmtDateTime } from "@/lib/format";
import { eventPage } from "@/lib/guard";
import { sessionDetail } from "@/modules/trainings/queries";

export const metadata = { title: "Yoklama" };
export default async function Page({ params }: { params: Promise<{ slug: string; session: string }> }) {
  const { slug, session } = await params, { event, user, can, locked } = await eventPage(slug, "event.view");
  const d = /^[0-9a-f-]{36}$/.test(session) ? await sessionDetail(event.id, session) : null; if (!d) notFound();
  const [mine] = await db.select().from(t.trainingStaff).where(and(eq(t.trainingStaff.trainingId, d.trainingId), eq(t.trainingStaff.userId, user.id)));
  if (!mine && !can("attendance.manage")) notFound();
  return <><PageHead title={d.title}><Link href={`/panel/${slug}/egitimler/${d.trainingId}`}>Eğitim sayfası</Link>. {d.session.label}, {fmtDateTime(d.session.startsAt)}</PageHead><SessionView d={d} locked={locked} /></>;
}
