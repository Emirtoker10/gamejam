import "./env";
import { startDb } from "./db";
import { runMigrations } from "./migrate";
import { restore } from "./backup-lib";
/** npm run db:restore -- yedek.ilmek [--uzerine-yaz] */
const source = process.argv.slice(2).find((a) => !a.startsWith("--")); if (!source) { console.error("Kullanım: npm run db:restore -- yedek.ilmek [--uzerine-yaz]"); process.exit(1); }
const pg = await startDb(); await runMigrations();
try { const s = await restore({ url: process.env.DATABASE_URL!, storage: process.env.STORAGE_DIR || ".data/storage", secret: process.env.BACKUP_KEY || process.env.APP_SECRET!, source, overwrite: process.argv.includes("--uzerine-yaz") });
  console.log(`Geri yüklendi: ${s.rows} kayıt, ${s.files} dosya.${s.previousStorage ? ` Önceki dosyalar: ${s.previousStorage}` : ""}`); }
catch (e) { console.error((e as Error).message); process.exitCode = 1; } finally { await pg?.stop(); }
