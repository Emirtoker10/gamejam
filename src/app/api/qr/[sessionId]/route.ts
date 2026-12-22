import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { db, t } from "@/db/client";
import { env } from "@/lib/env";
import { forbidden, notFound, unauthenticated } from "@/lib/errors";
import { route } from "@/lib/http";
import { qrToken } from "@/modules/attendance/rules";
import { bySession, getEvent } from "@/modules/shared";
import { canTeach } from "@/modules/trainings/commands";

export const GET = route<{ sessionId: string }>(async (_req, { sessionId }, user) => {
  if (!user) throw unauthenticated();
  const eventId = await bySession(db, { sessionId });
  const [s] = await db.select().from(t.attendanceSessions).where(eq(t.attendanceSessions.id, sessionId));
  if (!s) throw notFound("Oturum");
  if (!(await db.transaction((tx) => canTeach({ tx, user }, eventId, s.trainingId)))) throw forbidden();
  const [{ n } = { n: 0 }] = await db.select({ n: db.$count(t.attendance, eq(t.attendance.sessionId, sessionId)) }).from(t.attendanceSessions).limit(1);
  if (!s.qrOpenUntil || s.qrOpenUntil < new Date()) return Response.json({ open: false, count: n });
  const seconds = (await getEvent(db, eventId)).config.attendance.qrSeconds;
  const url = `${env.APP_URL}/yoklama#${qrToken(s.id, s.qrSecret, seconds)}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return Response.json({ open: true, svg, count: n, refreshIn: seconds * 1000 - (Date.now() % (seconds * 1000)), until: s.qrOpenUntil }, { headers: { "cache-control": "no-store" } });
});
