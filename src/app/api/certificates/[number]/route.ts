import { eq } from "drizzle-orm";
import { db, t } from "@/db/client";
import { can } from "@/lib/command";
import { notFound } from "@/lib/errors";
import { attachment, route } from "@/lib/http";
import { certificatePdf } from "@/modules/certificates/pdf";

export const GET = route<{ number: string }>(async (_req, { number }, user) => {
  const [cert] = await db.select().from(t.certificates).where(eq(t.certificates.number, number));
  if (!cert || !(cert.userId === user?.id || (await can(db, user, cert.eventId, "certificates.manage")))) throw notFound("Belge");
  return new Response(new Uint8Array(await certificatePdf(cert)), { headers: { "content-type": "application/pdf", "content-disposition": attachment(`${cert.number}.pdf`, true), "cache-control": "private, no-store" } });
});
