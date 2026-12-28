import "./env";
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { startDb } from "./db";
import { runMigrations } from "./migrate";

/** E2E sunucusu: ayrı veritabanı, ayrı klasör; her koşuda örnek veri baştan kurulur. E2E_VERCEL=1: diski ve işleyicisi olmayan barındırma koşulları. Derlemeyi `npm run build` ile alın. */
if (!existsSync(".next/BUILD_ID")) throw new Error("Önce npm run build çalıştırın.");
const pg = await startDb(), url = new URL(process.env.DATABASE_URL!); url.pathname = "/ilmek_e2e";
Object.assign(process.env, { DATABASE_URL: url.toString(), APP_ENV: "test", APP_URL: "http://localhost:3100", STORAGE_DIR: ".data/e2e/storage", MAIL_DIR: ".data/e2e/mail", SEED_PASSWORD: "e2e-yalnizca-test-parolasi", SEED_ACCOUNTS: ".data/e2e/hesaplar.txt", WORKER_INLINE: "1", ...(process.env.E2E_VERCEL && { WORKER_INLINE: "0", WORKER_ON_REQUEST: "1", STORAGE_DRIVER: "db", MAX_UPLOAD_MB: "19" }), SMTP_URL: "", GITHUB_API: "http://127.0.0.1:9", GAMES_ORIGIN: "", NODE_ENV: "production" });
rmSync(".data/e2e", { recursive: true, force: true });
await runMigrations(url.toString());
const run = (args: string[]) => spawn(process.execPath, args, { stdio: "inherit", env: process.env });
await new Promise<void>((ok, no) => run(["--import", "tsx", "--conditions=react-server", "scripts/seed.ts", "--sifirla"]).on("exit", (c) => (c ? no(new Error("Örnek veri kurulamadı")) : ok())));
const web = run(["node_modules/next/dist/bin/next", "start", "-p", "3100"]);
const stop = async () => { web.kill(); await pg?.stop(); process.exit(0); };
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => void stop());
web.on("exit", (c) => process.exit(c ?? 0));
