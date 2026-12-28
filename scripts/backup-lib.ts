import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { Client } from "pg";

/**
 * Tek dosyalık şifreli yedek: veritabanı satırları + yüklenen dosyalar. Biçim: "ILMEK1" | tuz(16) | iv(12) | AES-256-GCM(gzip(NDJSON)) | etiket(16).
 * Kişisel veri içerdiği için şifresiz yedek seçeneği bilerek yoktur. Harici araç (pg_dump) gerekmez.
 */
const MAGIC = Buffer.from("ILMEK1"), HEAD = MAGIC.length + 28, q = (name: string) => `"${name.replaceAll('"', '""')}"`;
const keyOf = (secret: string, salt: Buffer) => { if (secret.length < 16) throw new Error("BACKUP_KEY en az 16 karakter olmalı."); return scryptSync(secret, salt, 32); };
const tables = async (c: Client) => (await c.query<{ name: string }>("select tablename as name from pg_tables where schemaname = 'public' order by 1")).rows.map((r) => r.name);
async function* walk(dir: string, base = dir): AsyncGenerator<string> { if (!existsSync(dir)) return; for (const e of await readdir(dir, { withFileTypes: true })) { const full = path.join(dir, e.name); if (e.isDirectory()) yield* walk(full, base); else yield path.relative(base, full).replaceAll("\\", "/"); } }
const connect = async (url: string) => { const c = new Client({ connectionString: url }); await c.connect(); return c; };
const schemaVersion = async (c: Client) => (await c.query<{ hash: string }>("select hash from drizzle.__drizzle_migrations order by id")).rows.map((r) => r.hash).join(",");

export type Summary = { rows: number; files: number; tables: Record<string, number> };

export async function backup(o: { url: string; storage: string; secret: string; target: string }): Promise<Summary> {
  const c = await connect(o.url), sum: Summary = { rows: 0, files: 0, tables: {} };
  async function* lines() {
    // Tek anlık görüntü: yedek sürerken yapılan yazmalar tutarsız kayıt bırakmaz.
    await c.query("begin isolation level repeatable read read only");
    yield JSON.stringify({ k: "head", at: new Date().toISOString(), schema: await schemaVersion(c) }) + "\n";
    for (const name of await tables(c)) {
      await c.query(`declare cur no scroll cursor for select to_jsonb(x)::text as j from ${q(name)} x`);
      sum.tables[name] = 0;
      const step = name === "file_blobs" ? 10 : 500; // dosya parçaları büyüktür
      for (;;) { const { rows } = await c.query<{ j: string }>(`fetch ${step} from cur`); if (!rows.length) break; for (const r of rows) yield `{"k":"row","t":${JSON.stringify(name)},"r":${r.j}}\n`; sum.tables[name] += rows.length; sum.rows += rows.length; }
      await c.query("close cur");
    }
    await c.query("commit");
    for await (const p of walk(o.storage)) {
      const data = await readFile(path.join(o.storage, p)).catch(() => null); if (!data) continue; // yedek sırasında silinmiş
      yield `{"k":"file","p":${JSON.stringify(p)},"h":"${createHash("sha256").update(data).digest("hex")}","d":"${data.toString("base64")}"}\n`; sum.files++;
    }
    yield JSON.stringify({ k: "end", rows: sum.rows, files: sum.files }) + "\n";
  }
  const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", keyOf(o.secret, salt), iv), partial = `${o.target}.yarim`;
  await mkdir(path.dirname(path.resolve(o.target)), { recursive: true });
  try {
    await writeFile(partial, Buffer.concat([MAGIC, salt, iv]), { mode: 0o600 });
    await pipeline(Readable.from(lines()), createGzip(), cipher, createWriteStream(partial, { flags: "a" }));
    await writeFile(partial, cipher.getAuthTag(), { flag: "a" });
    await rename(partial, o.target); // yarım dosya hiçbir zaman geçerli yedek adını almaz
  } catch (e) { await rm(partial, { force: true }); throw e; } finally { await c.end(); }
  return sum;
}

export async function restore(o: { url: string; storage: string; secret: string; source: string; overwrite: boolean }): Promise<Summary & { previousStorage: string | null }> {
  const { size } = await stat(o.source), fd = await open(o.source), head = Buffer.alloc(HEAD), tag = Buffer.alloc(16);
  await fd.read(head, 0, HEAD, 0); await fd.read(tag, 0, 16, size - 16); await fd.close();
  if (size < HEAD + 16 || !head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Bu dosya bir İlmek yedeği değil.");
  const decipher = createDecipheriv("aes-256-gcm", keyOf(o.secret, head.subarray(MAGIC.length, MAGIC.length + 16)), head.subarray(MAGIC.length + 16)); decipher.setAuthTag(tag);
  const c = await connect(o.url), fresh = `${path.resolve(o.storage)}.geri-${Date.now()}`, sum: Summary = { rows: 0, files: 0, tables: {} };
  let previousStorage: string | null = null, ended = false;
  try {
    const known = new Set(await tables(c)), { rows: [users] } = await c.query<{ n: number }>("select count(*)::int as n from users");
    if (users!.n && !o.overwrite) throw new Error("Hedef veritabanı boş değil. Üzerine yazmak için --uzerine-yaz ekleyin.");
    await mkdir(fresh, { recursive: true });
    await c.query("begin");
    // Arşiv kilidi ve (döngüsel) yabancı anahtarlar yalnızca bu transaction içinde kaldırılır, sonda doğrulanarak geri kurulur.
    // Tablo sahibi olmak yeter; süper kullanıcı vermeyen barındırmalarda (Neon) da çalışır.
    const { rows: links } = await c.query<{ tbl: string; name: string; def: string }>("select conrelid::regclass::text as tbl, conname as name, pg_get_constraintdef(oid) as def from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace");
    for (const l of links) await c.query(`alter table ${l.tbl} drop constraint ${q(l.name)}`);
    for (const name of known) await c.query(`alter table ${q(name)} disable trigger user`);
    await c.query(`truncate ${[...known].map(q).join(", ")}`);
    let batch: string[] = [], current = "", weight = 0;
    const flush = async () => { if (batch.length) await c.query(`insert into ${q(current)} overriding system value select * from jsonb_populate_recordset(null::${q(current)}, $1::jsonb)`, [`[${batch.join(",")}]`]); batch = []; weight = 0; };
    const plain = createReadStream(o.source, { start: HEAD, end: size - 17 }).pipe(decipher).pipe(createGunzip());
    const failed = new Promise<never>((_, no) => { const f = () => no(new Error("Yedek açılamadı: anahtar yanlış ya da dosya bozulmuş.")); decipher.on("error", f); plain.on("error", f); });
    const read = async () => {
      for await (const line of createInterface({ input: plain, crlfDelay: Infinity })) {
        const x = JSON.parse(line) as { k: string; t: string; r: unknown; p: string; h: string; d: string; schema: string; rows: number; files: number };
        if (x.k === "head") { if (x.schema !== (await schemaVersion(c))) throw new Error("Yedek farklı bir şema sürümünden. Önce o sürümün migrasyonlarını uygulayın."); }
        else if (x.k === "row") { if (!known.has(x.t)) throw new Error(`Bilinmeyen tablo: ${x.t}`); if (x.t !== current || batch.length >= 300 || weight > 8_000_000) { await flush(); current = x.t; } const text = JSON.stringify(x.r); batch.push(text); weight += text.length; sum.rows++; sum.tables[x.t] = (sum.tables[x.t] ?? 0) + 1; }
        else if (x.k === "file") { const to = path.resolve(fresh, x.p); if (!to.startsWith(fresh + path.sep)) throw new Error("Geçersiz dosya yolu."); const data = Buffer.from(x.d, "base64"); if (createHash("sha256").update(data).digest("hex") !== x.h) throw new Error(`Dosya özeti tutmuyor: ${x.p}`); await mkdir(path.dirname(to), { recursive: true }); await writeFile(to, data); sum.files++; }
        else if (x.k === "end") { ended = x.rows === sum.rows && x.files === sum.files; }
      }
      await flush();
    };
    await Promise.race([read(), failed]);
    if (!ended) throw new Error("Yedek eksik: satır ya da dosya sayısı tutmuyor.");
    for (const name of known) await c.query(`alter table ${q(name)} enable trigger user`);
    for (const l of links) await c.query(`alter table ${l.tbl} add constraint ${q(l.name)} ${l.def}`);
    await c.query("commit");
    if (existsSync(o.storage)) { previousStorage = `${path.resolve(o.storage)}.eski-${Date.now()}`; await rename(o.storage, previousStorage); } // eski dosyalar silinmez, kenara alınır
    await rename(fresh, o.storage);
    return { ...sum, previousStorage };
  } catch (e) { await c.query("rollback").catch(() => {}); await rm(fresh, { recursive: true, force: true }); throw e; } finally { await c.end(); }
}
