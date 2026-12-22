import "./env";
import { startDb } from "./db";
import { backup } from "./backup-lib";
/** npm run db:backup [-- hedef.ilmek]  Anahtar: BACKUP_KEY (yoksa APP_SECRET). Anahtarı yedekten ayrı yerde saklayın. */
const pg = await startDb(), target = process.argv[2] ?? `backups/ilmek-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.ilmek`;
const s = await backup({ url: process.env.DATABASE_URL!, storage: process.env.STORAGE_DIR || ".data/storage", secret: process.env.BACKUP_KEY || process.env.APP_SECRET!, target });
console.log(`Yedek alındı: ${target} (${s.rows} kayıt, ${s.files} dosya, şifreli)`); await pg?.stop();
