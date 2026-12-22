import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fromBuffer, type Entry, type ZipFile } from "yauzl";
import { badInput } from "@/lib/errors";

const MAX_ENTRIES = 3000, MAX_TOTAL = 300 * 1024 * 1024;
/** Tarayıcıda çalışacak paketten yalnızca bu türler açılır ve sunulur. */
export const WEB_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json",
  wasm: "application/wasm", data: "application/octet-stream", pck: "application/octet-stream", bin: "application/octet-stream", mem: "application/octet-stream", unityweb: "application/octet-stream",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", bmp: "image/bmp",
  mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm", ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2",
  txt: "text/plain; charset=utf-8", xml: "application/xml", glb: "model/gltf-binary", gltf: "model/gltf+json", atlas: "text/plain; charset=utf-8", fnt: "text/plain; charset=utf-8", map: "application/json",
};
export const extOf = (name: string) => name.toLowerCase().split(".").at(-1) ?? "";

const open = (buf: Buffer) => new Promise<ZipFile>((ok, no) => fromBuffer(buf, { lazyEntries: true, validateEntrySizes: true }, (e, z) => (e ? no(e) : ok(z))));
// yauzl, "../" içeren ve mutlak yolları kendisi reddeder (validateFileName); hata "error" olayıyla gelir.
// Geri çağrı async sarmalanır: içeride fırlayan hata olay döngüsüne kaçıp süreci düşürmek yerine promise'i reddeder.
function eachEntry(zip: ZipFile, fn: (e: Entry) => Promise<void> | void) {
  return new Promise<void>((ok, no) => {
    zip.on("error", no).on("end", ok).on("entry", (e: Entry) => { (async () => fn(e))().then(() => zip.readEntry(), (error) => { zip.close(); no(error); }); });
    zip.readEntry();
  });
}
const isLink = (e: Entry) => ((e.externalFileAttributes >>> 16) & 0o170000) === 0o120000;

/** İçeriği açmadan arşiv dizinini denetler: sayı, toplam boyut (zip bombası), sembolik bağlantı, yol kaçışı. */
export async function inspectZip(buf: Buffer) {
  let count = 0, total = 0;
  const names: string[] = [];
  try {
    await eachEntry(await open(buf), (e) => {
      count++; total += e.uncompressedSize;
      if (count > MAX_ENTRIES) throw badInput(`Arşivde en fazla ${MAX_ENTRIES} dosya olabilir.`);
      if (total > MAX_TOTAL || (e.uncompressedSize > 10 * 1024 * 1024 && e.uncompressedSize > e.compressedSize * 200)) throw badInput("Arşiv açıldığında izin verilen boyutu aşıyor.");
      if (isLink(e)) throw badInput("Arşiv sembolik bağlantı içeremez.");
      if (!e.fileName.endsWith("/")) names.push(e.fileName);
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AppError") throw error;
    throw badInput("ZIP dosyası bozuk ya da güvenli olmayan yollar içeriyor.");
  }
  const index = names.filter((n) => /(^|\/)index\.html$/i.test(n)).sort((a, b) => a.split("/").length - b.split("/").length)[0];
  // index.html kökte ya da tek üst klasörde olmalı
  const playableRoot = index && index.split("/").length <= 2 ? index.slice(0, index.length - "index.html".length) : null;
  return { count, total, playableRoot };
}

export async function extractWeb(buf: Buffer, root: string, target: string) {
  let written = 0;
  const base = path.resolve(target);
  const zip = await open(buf);
  await eachEntry(zip, async (e) => {
    if (e.fileName.endsWith("/") || !e.fileName.startsWith(root) || isLink(e) || !WEB_TYPES[extOf(e.fileName)]) return;
    const file = path.resolve(base, e.fileName.slice(root.length));
    if (!file.startsWith(base + path.sep)) throw new Error("Yol kaçışı");
    written += e.uncompressedSize;
    if (written > MAX_TOTAL) throw new Error("Boyut sınırı");
    await mkdir(path.dirname(file), { recursive: true });
    const stream = await new Promise<NodeJS.ReadableStream>((ok, no) => zip.openReadStream(e, (err, s) => (err ? no(err) : ok(s))));
    await pipeline(stream, createWriteStream(file));
  });
}
