import { SupportList } from "@/components/panel/Support";
import { PageHead } from "@/components/ui";
import { eventPage } from "@/lib/guard";
import { supportQueue } from "@/modules/teams/queries";
export const metadata = { title: "Destek talepleri" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) { const { event, locked } = await eventPage((await params).slug, "support.handle"); return <><PageHead title="Destek talepleri">Takımların yarışma sırasında istediği yardımlar.</PageHead><SupportList rows={await supportQueue(event.id)} locked={locked} /></>; }
