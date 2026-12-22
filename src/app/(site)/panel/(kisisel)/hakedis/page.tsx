import type { Metadata } from "next";
import { EarningsTable } from "@/components/panel/Earnings";
import { Empty, PageHead, Stats } from "@/components/ui";
import { db } from "@/db/client";
import { fmtHours, fmtMoney } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { listEarnings } from "@/modules/finance/queries";

export const metadata: Metadata = { title: "Hakedişlerim" };
export default async function Page() {
  const rows = await listEarnings(db, { userId: (await requireUser()).id }), sum = (s?: string) => rows.filter((r) => !s || r.status === s).reduce((a, r) => a + r.amount, 0);
  return <div className="stack loose"><PageHead title="Hakedişlerim">Yalnızca kendi eğitimleriniz. Süreler organizatör onayından sonra hakedişe dönüşür.</PageHead>
    {rows.length ? <><Stats items={[["Toplam süre", fmtHours(rows.reduce((a, r) => a + r.minutes, 0))], ["Toplam tutar", fmtMoney(sum())], ["Ödenen", fmtMoney(sum("paid"))], ["Bekleyen", fmtMoney(sum() - sum("paid"))]]} /><EarningsTable rows={rows} /></> : <Empty>Onaylanmış eğitim süreniz yok.</Empty>}</div>;
}
