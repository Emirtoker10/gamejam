import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { Client } from "pg";
import { afterAll } from "vitest";

const name = `ilmek_t_${randomBytes(5).toString("hex")}`;
const base = new URL(process.env.TEST_DB_BASE!);
const run = async (sql: string) => { const c = new Client({ connectionString: base.toString() }); await c.connect(); await c.query(sql); await c.end(); };

// CREATE DATABASE … TEMPLATE eş zamanlı bağlantıda çakışabilir; kısa aralıkla yeniden denenir.
for (let i = 0; ; i++) {
  try { await run(`create database ${name} template ilmek_template`); break; } catch (e) { if (i > 40) throw e; await new Promise((r) => setTimeout(r, 100 + Math.random() * 200)); }
}
const url = new URL(base); url.pathname = `/${name}`;
Object.assign(process.env, {
  DATABASE_URL: url.toString(), APP_ENV: "test", APP_URL: "http://localhost:3000", APP_SECRET: "test-secret-test-secret-test-secret-000",
  STORAGE_DIR: `.data/test/${name}/storage`, MAIL_DIR: `.data/test/${name}/mail`, SMTP_URL: "", CLAMAV_HOST: "", GITHUB_TOKEN: "",
});
afterAll(async () => {
  const { pool } = await import("@/db/client");
  await pool.end();
  await run(`drop database if exists ${name} with (force)`);
  await rm(`.data/test/${name}`, { recursive: true, force: true });
});
