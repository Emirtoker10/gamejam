import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { db, t } from "@/db/client";
import { notFound } from "@/lib/errors";
import { attachment, route } from "@/lib/http";
import { streamStored } from "@/lib/storage";
import { canReadVersion } from "@/modules/files/access";

/** Oyun dosyası yalnızca indirme olarak verilir; sunucuda hiçbir zaman çalıştırılmaz. */
export const GET = route<{ id: string }>(async (_req, { id }, user) => {
  const row = await canReadVersion(db, user, id);
  if (!row?.game_versions.fileId) throw notFound("Sürüm");
  const [file] = await db.select().from(t.files).where(eq(t.files.id, row.game_versions.fileId));
  return new Response(Readable.toWeb(streamStored(file!.storageKey)) as ReadableStream, { headers: {
    "content-type": "application/octet-stream", "content-length": String(file!.size), "content-disposition": attachment(`${row.games.slug}-v${row.game_versions.number}.zip`), "x-content-type-options": "nosniff", "cache-control": "private, no-store",
  } });
});
