import { db, t } from "@/db/client";
import { requireCan } from "@/lib/command";
import { notFound } from "@/lib/errors";
import { slugify } from "@/lib/format";
import { attachment, route } from "@/lib/http";
import { hit } from "@/lib/rate-limit";
import { toCsv, toPdf, toXlsx } from "@/modules/reports/export";
import { REPORTS } from "@/modules/reports/queries";
import { getEvent } from "@/modules/shared";

const TYPES = { csv: "text/csv; charset=utf-8", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf" } as const;

export const GET = route<{ eventId: string; report: string }>(async (req, { eventId, report }, user) => {
  const def = Object.hasOwn(REPORTS, report) ? REPORTS[report] : undefined;
  const format = (new URL(req.url).searchParams.get("format") ?? "csv") as keyof typeof TYPES;
  if (!def || !Object.hasOwn(TYPES, format)) throw notFound("Rapor");
  const event = await getEvent(db, eventId);
  const who = await requireCan(db, user, eventId, def.permission);
  await hit("export", who.id, 60, 3600);
  const table = await def.build(db, eventId);
  await db.insert(t.auditLogs).values({ actorId: who.id, eventId, action: "reports.export", data: { report, format, rows: table.rows.length } });
  const body = format === "csv" ? toCsv(table) : format === "xlsx" ? new Uint8Array(await toXlsx(table)) : new Uint8Array(await toPdf(table, event.name));
  return new Response(body, { headers: { "content-type": TYPES[format], "content-disposition": attachment(`${event.slug}-${slugify(def.label)}.${format}`), "cache-control": "no-store" } });
});
