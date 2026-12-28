import "./env";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { backup, restore } from "./backup-lib";
import { startDb } from "./db";
import { runMigrations } from "./migrate";

/**
 * npm run demo:yayinla [-- --uzerine-yaz]
 * Örnek veriyi bu bilgisayarda, geçici bir veritabanında kurar ve tek transaction'da canlı veritabanına aktarır.
 * Uzaktaki veritabanında adım adım kurmak binlerce ağ gidiş dönüşü demektir. Dolu bir veritabanı --uzerine-yaz olmadan değişmez.
 */
const live = process.env.CANLI_DATABASE_URL, overwrite = process.argv.includes("--uzerine-yaz");
if (!live) { console.error(".env dosyasına CANLI_DATABASE_URL ekleyin (Neon'un havuzsuz bağlantı adresi)."); process.exit(1); }
const accounts = ".data/canli-hesaplar.txt", work = path.resolve(".data/yayin"), secret = "gecici-aktarim-anahtari", file = path.join(work, "ornek.ilmek");

const remote = new Client({ connectionString: live }); await remote.connect();
const { rows: [has] } = await remote.query<{ users: string | null }>("select to_regclass('public.users')::text as users");
const filled = has!.users !== null && (await remote.query("select 1 from users limit 1")).rowCount! > 0;
await remote.end();
if (filled && !overwrite) { console.error("Canlı veritabanında kayıt var. Hepsini silip örnek veriyle değiştirmek için: npm run demo:yayinla -- --uzerine-yaz"); process.exit(1); }

const pg = await startDb(), local = new URL(process.env.DATABASE_URL!), admin = new URL(local); local.pathname = "/ilmek_yayin"; admin.pathname = "/postgres";
const run = async (...queries: string[]) => { const c = new Client({ connectionString: admin.toString() }); await c.connect(); for (const s of queries) await c.query(s); await c.end(); };
const drop = "drop database if exists ilmek_yayin with (force)";
try {
  rmSync(work, { recursive: true, force: true });
  await run(drop, "create database ilmek_yayin template template0 encoding 'UTF8'");
  await runMigrations(local.toString());
  // Parola sabit kalır: veri yenilenince paylaşılmış demo parolası değişmez.
  const password = process.env.SEED_PASSWORD || (existsSync(accounts) ? /parolası: (\S+)/.exec(readFileSync(accounts, "utf8"))?.[1] : "") || "";
  await new Promise<void>((ok, no) => spawn(process.execPath, ["--import", "tsx", "--conditions=react-server", "scripts/seed.ts"], {
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, DATABASE_URL: local.toString(), APP_ENV: "development", STORAGE_DRIVER: "db", STORAGE_DIR: path.join(work, "bos"), MAIL_DIR: path.join(work, "mail"), SMTP_URL: "", SEED_ACCOUNTS: accounts, SEED_PASSWORD: password },
  }).on("exit", (code) => (code ? no(new Error("Örnek veri kurulamadı")) : ok())));
  console.log("Örnek veri hazır, aktarılıyor…");
  await runMigrations(live);
  await backup({ url: local.toString(), storage: path.join(work, "bos"), secret, target: file });
  const sum = await restore({ url: live, storage: path.join(work, "yok"), secret, source: file, overwrite });
  console.log(`Aktarıldı: ${sum.rows} kayıt. Demo hesapları ve parola: ${accounts}`);
} finally { await run(drop); rmSync(work, { recursive: true, force: true }); await pg?.stop(); }
