import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { connect } from "node:net";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { t, type Tx } from "@/db/client";
import { env } from "./env";
import { randomToken, sha256 } from "./crypto";
import { AppError, badInput } from "./errors";
import type { Ctx } from "./command";

type Scope = "public" | "event" | "private";
type Detected = { mime: string; ext: string };

/** İçerik imzasıyla tür tespiti: uzantıya ve istemcinin bildirdiği türe güvenilmez. */
export function detect(buf: Buffer): Detected | null {
  const hex = buf.subarray(0, 12).toString("hex");
  const ascii = buf.subarray(0, 16).toString("latin1");
  if (ascii.startsWith("%PDF-")) return { mime: "application/pdf", ext: "pdf" };
  if (hex.startsWith("ffd8ff")) return { mime: "image/jpeg", ext: "jpg" };
  if (hex.startsWith("89504e470d0a1a0a")) return { mime: "image/png", ext: "png" };
  if (ascii.startsWith("GIF8")) return { mime: "image/gif", ext: "gif" };
  if (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (ascii.slice(4, 8) === "ftyp") return /avif|avis/.test(ascii.slice(8, 12)) ? { mime: "image/avif", ext: "avif" } : { mime: "video/mp4", ext: "mp4" };
  if (hex.startsWith("1a45dfa3")) return { mime: "video/webm", ext: "webm" };
  if (hex.startsWith("504b0304")) return { mime: "application/zip", ext: "zip" };
  return null;
}

const MB = 1024 * 1024;
export const IMAGE = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
const RULES = {
  transcript: { max: 10, types: ["application/pdf"], label: "PDF" },
  image: { max: 12, types: IMAGE, label: "JPG, PNG, WebP, GIF veya AVIF" },
  video: { max: 80, types: ["video/mp4", "video/webm"], label: "MP4 veya WebM" },
  material: { max: 50, types: ["application/pdf", "application/zip", "video/mp4", "video/webm", ...IMAGE], label: "PDF, ZIP, görsel veya video" },
  game: { max: 100, types: ["application/zip"], label: "ZIP" },
} as const;
export type UploadRule = keyof typeof RULES;
const USER_QUOTA_MB = 1024;

export const storagePath = (key: string) => {
  if (!/^[\w-]+(\/[\w-]+)*$/.test(key)) throw new Error("Geçersiz depolama anahtarı");
  return path.join(/* turbopackIgnore: true */ env.STORAGE_DIR, key);
};

/** Yaygın zararlı içerik işaretleri + (varsa) ClamAV taraması. */
async function scan(buf: Buffer, mime: string) {
  const text = buf.toString("latin1");
  if (text.includes("EICAR-STANDARD-ANTIVIRUS-TEST-FILE")) throw badInput("Dosya zararlı içerik taramasından geçemedi.");
  if (mime === "application/pdf" && /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction\s*<<[^>]*\/JS)\b/.test(text)) {
    throw badInput("PDF etkin içerik (betik ya da gömülü dosya) barındırıyor. Belgeyi yeniden PDF olarak yazdırıp yükleyin.");
  }
  if (env.CLAMAV_HOST) await clamScan(buf);
}

function clamScan(buf: Buffer) {
  return new Promise<void>((resolve, reject) => {
    const socket = connect({ host: env.CLAMAV_HOST!, port: env.CLAMAV_PORT });
    // Tarayıcı ayarlanmış ama yanıt vermiyorsa dosya kabul edilmez (güvenli taraf).
    const fail = () => { socket.destroy(); reject(new AppError(503, "Dosya tarayıcısı şu an yanıt vermiyor, az sonra tekrar deneyin.")); };
    socket.setTimeout(20_000, fail).on("error", fail).on("connect", () => {
      socket.write("zINSTREAM\0");
      for (let i = 0; i < buf.length; i += 65536) {
        const chunk = buf.subarray(i, i + 65536), size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size); socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
    let reply = "";
    socket.on("data", (d) => (reply += d)).on("end", () =>
      reply.includes("FOUND") ? reject(badInput("Dosya zararlı içerik taramasından geçemedi.")) : reply.includes("OK") ? resolve() : fail());
  });
}

const cleanName = (name: string) =>
  name.normalize("NFC").replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/^\.+/, "").slice(-120) || "dosya";

type SaveOptions = { rule: UploadRule; scope: Scope; kind: string; eventId?: string | null; width?: number; field?: string };

export async function saveUpload(ctx: Ctx, file: File, opts: SaveOptions) {
  const rule = RULES[opts.rule];
  const fail = (message: string) => badInput(message, opts.field ? { [opts.field]: message } : undefined);
  if (file.size > rule.max * MB) throw fail(`Dosya en fazla ${rule.max} MB olabilir.`);
  const buf = Buffer.from(await file.arrayBuffer());
  const type = detect(buf);
  if (!type || !(rule.types as readonly string[]).includes(type.mime)) throw fail(`Bu dosya türü kabul edilmiyor. Beklenen: ${rule.label}.`);
  await scan(buf, type.mime);
  if (opts.rule === "image" || (opts.rule === "material" && IMAGE.includes(type.mime))) return saveImage(ctx, buf, cleanName(file.name), opts);
  return store(ctx, buf, { ...opts, name: cleanName(file.name), mime: type.mime });
}

/** Görseller yeniden kodlanır: boyut küçülür, EXIF/GPS verisi ve gizlenmiş yükler atılır. */
export async function saveImage(ctx: Ctx, buf: Buffer, name: string, opts: SaveOptions) {
  try {
    const { data, info } = await sharp(buf, { limitInputPixels: 50_000_000 }).rotate()
      .resize({ width: opts.width ?? 1920, height: opts.width ?? 1920, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    return store(ctx, data, { ...opts, name: name.replace(/\.\w+$/, "") + ".webp", mime: "image/webp", width: info.width, height: info.height });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw badInput("Görsel okunamadı; dosya bozuk olabilir.");
  }
}

export async function store(ctx: Ctx, buf: Buffer, o: { scope: Scope; kind: string; eventId?: string | null; name: string; mime: string; width?: number; height?: number }) {
  if (ctx.user) {
    const [row] = await ctx.tx.select({ used: sql<number>`coalesce(sum(${t.files.size}), 0)::float8` }).from(t.files).where(eq(t.files.ownerId, ctx.user.id));
    if (row!.used + buf.length > USER_QUOTA_MB * MB) throw new AppError(413, `Kişisel depolama kotanız (${USER_QUOTA_MB} MB) doldu.`);
  }
  const root = o.scope === "public" ? "public" : "private";
  const name = randomToken(24);
  const storageKey = `${root}/${name.slice(0, 2)}/${name}`;
  const target = storagePath(storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, buf, { flag: "wx" });
  ctx.onRollback(() => rm(target, { force: true }));
  const [saved] = await ctx.tx.insert(t.files).values({
    storageKey, scope: o.scope, kind: o.kind, ownerId: ctx.user?.id ?? null, eventId: o.eventId ?? null,
    name: o.name, mime: o.mime, size: buf.length, sha256: sha256(buf), width: o.width ?? null, height: o.height ?? null,
  }).returning();
  return saved!;
}

export async function removeFile(tx: Tx, fileId: string) {
  const [gone] = await tx.delete(t.files).where(eq(t.files.id, fileId)).returning();
  // Diskten silme bakım işine bırakılır; transaction geri alınırsa dosya kaybolmaz.
  if (gone) await tx.insert(t.jobs).values({ type: "file.unlink", payload: { key: gone.storageKey } });
}

export const readStored = (key: string) => readFile(storagePath(key));
export const statStored = (key: string) => stat(storagePath(key));
export const streamStored = (key: string, range?: { start: number; end: number }) => createReadStream(storagePath(key), range);
export const unlinkStored = (key: string) => rm(storagePath(key), { force: true, recursive: true });
