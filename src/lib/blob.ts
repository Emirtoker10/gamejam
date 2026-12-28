import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { pipeline } from "node:stream/promises";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { db, t, type Exec } from "@/db/client";
import { env } from "./env";

/**
 * Dosya içeriğinin durduğu yer. "disk": kalıcı diski olan sunucu. "db": kalıcı diski olmayan barındırma (Vercel);
 * içerik parçalar halinde `file_blobs` tablosunda tutulur ve kayıtla aynı transaction'da yazılır.
 */
const inDb = () => env.STORAGE_DRIVER === "db";
const PART = 512 * 1024;
const pathOf = (key: string) => {
  const root = path.resolve(/* turbopackIgnore: true */ env.STORAGE_DIR), full = path.resolve(root, key);
  if (!full.startsWith(root + path.sep)) throw new Error("Geçersiz depolama anahtarı");
  return full;
};
const partsOf = (key: string) => eq(t.fileBlobs.key, key);

async function insertParts(tx: Exec, key: string, buf: Buffer) {
  // Boş dosyanın da bir parçası olur; yoksa "bulunamadı" ile karışır.
  for (let part = 0; part === 0 || part * PART < buf.length; part++) await tx.insert(t.fileBlobs).values({ key, part, data: buf.subarray(part * PART, (part + 1) * PART) });
}

/** Geri alma işlevi döner: disk, transaction geri alınınca kendiliğinden temizlenmez. */
export async function writeStored(tx: Exec, key: string, buf: Buffer): Promise<() => Promise<unknown>> {
  if (inDb()) { await insertParts(tx, key, buf); return async () => {}; }
  const target = pathOf(key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, buf, { flag: "wx" });
  return () => rm(target, { force: true });
}

/** Arşivden çıkan tek dosya; diskte akışla yazılır, belleğe alınmaz. */
export async function writeStream(key: string, stream: NodeJS.ReadableStream) {
  if (inDb()) return insertParts(db, key, await buffer(stream));
  await mkdir(path.dirname(pathOf(key)), { recursive: true });
  await pipeline(stream, createWriteStream(pathOf(key)));
}

/** Aynı transaction'da yazılmış dosyayı okumak için `tx` verilir. */
export async function readStored(key: string, tx: Exec = db): Promise<Buffer> {
  if (!inDb()) return readFile(pathOf(key));
  const rows = await tx.select({ data: t.fileBlobs.data }).from(t.fileBlobs).where(partsOf(key)).orderBy(asc(t.fileBlobs.part));
  if (!rows.length) throw new Error("Dosya bulunamadı");
  return Buffer.concat(rows.map((r) => r.data));
}

/** Boyut; dosya yoksa null. */
export async function sizeStored(key: string): Promise<number | null> {
  if (!inDb()) return stat(pathOf(key)).then((s) => (s.isFile() ? s.size : null), () => null);
  const [row] = await db.select({ size: sql<number | null>`sum(length(${t.fileBlobs.data}))::float8` }).from(t.fileBlobs).where(partsOf(key));
  return row!.size;
}

export function streamStored(key: string, range?: { start: number; end: number }): Readable {
  if (!inDb()) return createReadStream(pathOf(key), range);
  return Readable.from((async function* () {
    const start = range?.start ?? 0, end = range?.end ?? Infinity;
    for (let part = Math.floor(start / PART); part * PART <= end; part++) {
      const [row] = await db.select({ data: t.fileBlobs.data }).from(t.fileBlobs).where(and(partsOf(key), eq(t.fileBlobs.part, part)));
      if (!row) return;
      const from = Math.max(0, start - part * PART), to = Math.min(row.data.length, end - part * PART + 1);
      if (to > from) yield row.data.subarray(from, to);
      if (row.data.length < PART) return;
    }
  })(), { objectMode: false });
}

/** Dosyayı ya da klasörü (altındaki her şeyle) siler. */
export async function unlinkStored(key: string) {
  if (!inDb()) return void (await rm(pathOf(key), { force: true, recursive: true }));
  await db.delete(t.fileBlobs).where(or(partsOf(key), sql`starts_with(${t.fileBlobs.key}, ${`${key}/`})`));
}
