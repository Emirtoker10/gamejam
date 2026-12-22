import "../../scripts/env";
import { Client } from "pg";
import { startDb } from "../../scripts/db";
import { runMigrations } from "../../scripts/migrate";

/** Her test dosyası kendi veritabanında çalışır; böylece dosyalar paralel koşar ve birbirini etkilemez. */
export const FILES = 6;
export default async function setup() {
  const pg = process.env.CI_DATABASE ? null : await startDb();
  const base = new URL(process.env.DATABASE_URL!);
  const url = (name: string) => { const u = new URL(base); u.pathname = `/${name}`; return u.toString(); };
  const admin = new Client({ connectionString: url("postgres") });
  await admin.connect();
  await admin.query("drop database if exists ilmek_template with (force)");
  await admin.query("create database ilmek_template template template0 encoding 'UTF8'");
  await runMigrations(url("ilmek_template"));
  await admin.end();
  process.env.TEST_DB_BASE = url("postgres");
  return async () => { await pg?.stop(); };
}
