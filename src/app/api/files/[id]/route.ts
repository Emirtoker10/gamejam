import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { db, t } from "@/db/client";
import { notFound } from "@/lib/errors";
import { attachment, route } from "@/lib/http";
import { sizeStored, streamStored } from "@/lib/blob";
import { canReadFile } from "@/modules/files/access";

export const GET = route<{ id: string }>(async (req, { id }, user) => {
  const [file] = await db.select().from(t.files).where(eq(t.files.id, id));
  // Yetkisiz ile yok aynı yanıtı verir: dosyanın varlığı sızmaz.
  if (!file || !(await canReadFile(db, user, file))) throw notFound("Dosya");
  const size = await sizeStored(file.storageKey);
  if (size === null) throw notFound("Dosya");
  const open = file.scope === "public" && !file.kind.startsWith("media");
  const headers: Record<string, string> = {
    "content-type": file.mime, "accept-ranges": "bytes", etag: `"${file.sha256.slice(0, 32)}"`,
    "cache-control": open ? "public, max-age=31536000, immutable" : "private, max-age=300",
    "content-disposition": attachment(file.name, /^(image|video)\/|pdf$/.test(file.mime)), "x-content-type-options": "nosniff",
    // Tarayıcının PDF görüntüleyicisi sandbox içinde açılmaz; betikli PDF zaten yüklemede reddedilir.
    "content-security-policy": file.mime === "application/pdf" ? "frame-ancestors 'self'" : "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox",
  };
  if (req.headers.get("if-none-match") === headers.etag) return new Response(null, { status: 304, headers });
  const range = req.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    return new Response(Readable.toWeb(streamStored(file.storageKey, { start, end })) as ReadableStream, { status: 206, headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(streamStored(file.storageKey)) as ReadableStream, { headers: { ...headers, "content-length": String(size) } });
});
