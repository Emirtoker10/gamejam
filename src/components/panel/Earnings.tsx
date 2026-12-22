import type { ReactNode } from "react";
import { Badge, Table } from "@/components/ui";
import { fmtDate, fmtHours, fmtMoney, fmtShort } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/permissions";
import type { listEarnings } from "@/modules/finance/queries";

export type Earning = Awaited<ReturnType<typeof listEarnings>>[number];
export const EarningsTable = ({ rows, showPerson, actions }: { rows: Earning[]; showPerson?: boolean; actions?: (e: Earning) => ReactNode }) => <Table caption="Hakedişler" head={[...(showPerson ? ["Kişi"] : []), "Eğitim", "Süre", "Saatlik", "Tutar", "Durum", ...(actions ? ["İşlem"] : [])]}>
  {rows.map((e) => <tr key={e.id}>{showPerson && <td><span className="strong">{e.name}</span><br /><span className="soft small">{ROLE_LABELS[e.role]}</span></td>}
    <td>{e.training}<br /><span className="soft small">{showPerson ? "" : `${e.event}, `}{fmtDate(e.startsAt)}</span></td><td className="num nowrap">{fmtHours(e.minutes)}<br /><span className="soft small">planlanan {fmtHours(e.plannedMinutes)}</span></td><td className="num nowrap">{fmtMoney(e.hourly)}</td>
    <td className="num nowrap strong">{fmtMoney(e.amount)}{e.adjustments.length > 0 && <details><summary className="small">Düzeltmeler</summary><ul className="small" style={{ whiteSpace: "normal" }}>{e.adjustments.map((a, i) => <li key={i}>{fmtShort(a.at)}: {fmtHours(a.oldMinutes)}, {fmtMoney(a.oldAmount)} yerine {fmtHours(a.newMinutes)}, {fmtMoney(a.newAmount)}. {a.reason}</li>)}</ul></details>}</td>
    <td><Badge value={e.status} />{e.paidOn && <p className="soft small">{fmtDate(e.paidOn)}{e.paymentNote && `, ${e.paymentNote}`}</p>}</td>{actions && <td>{actions(e)}</td>}</tr>)}</Table>;
