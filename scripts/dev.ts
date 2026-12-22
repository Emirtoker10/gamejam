import "./env";
import { spawn, type ChildProcess } from "node:child_process";
import { Client } from "pg";
import { startDb } from "./db";
import { runMigrations } from "./migrate";

/** Tek komutla geliştirme ortamı: PostgreSQL + migrasyon + (boşsa) örnek veri + web + işleyici. */
const pg = await startDb();
await runMigrations();
const run = (args: string[], wait = false) => { const p = spawn(process.execPath, args, { stdio: "inherit", env: process.env }); return wait ? new Promise<void>((ok, no) => p.on("exit", (c) => (c ? no(new Error(`Çıkış kodu ${c}`)) : ok()))) : p; };
const tsx = ["--import", "tsx", "--conditions=react-server"];
const client = new Client({ connectionString: process.env.DATABASE_URL }); await client.connect();
const { rows } = await client.query("select count(*)::int as n from users"); await client.end();
if (!rows[0].n) await run([...tsx, "scripts/seed.ts"], true);

const port = new URL(process.env.APP_URL ?? "http://localhost:3000").port || "3000";
const children = [run(["node_modules/next/dist/bin/next", "dev", "-p", port]), run([...tsx, "src/worker/index.ts"])] as ChildProcess[];
let closing = false;
const stop = async () => { if (closing) return; closing = true; children.forEach((c) => c.kill()); await pg?.stop(); process.exit(0); };
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => void stop());
children.forEach((c) => c.on("exit", () => void stop()));
