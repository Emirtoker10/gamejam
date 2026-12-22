import "./env";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { connect } from "node:net";

const url = new URL(process.env.DATABASE_URL!);
const port = Number(url.port || 5432);

const isUp = () => new Promise<boolean>((done) => {
  const s = connect({ host: url.hostname, port }, () => { s.destroy(); done(true); }).on("error", () => done(false));
});

/** Geliştirme için kurulum gerektirmeyen gerçek PostgreSQL. Veri, OneDrive eşitlemesinin dışında (~/.ilmek) tutulur. */
export async function startDb() {
  if (await isUp()) return null;
  if (url.hostname !== "localhost") throw new Error("DATABASE_URL yanıt vermiyor.");
  const { default: EmbeddedPostgres } = await import("embedded-postgres"); // yalnızca geliştirme bağımlılığı
  const dir = process.env.PGDATA_DIR ?? path.join(homedir(), ".ilmek", "pgdata");
  const pg = new EmbeddedPostgres({
    databaseDir: dir, user: url.username, password: url.password, port, persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {}, onError: (e) => { if (e) console.error(String(e).trim()); },
  });
  if (!existsSync(path.join(dir, "PG_VERSION"))) await pg.initialise();
  await pg.start();
  const client = pg.getPgClient();
  await client.connect();
  for (const name of [url.pathname.slice(1), "ilmek_test", "ilmek_e2e"]) {
    const { rowCount } = await client.query("select 1 from pg_database where datname = $1", [name]);
    if (!rowCount) await client.query(`create database "${name}" template template0 encoding 'UTF8'`);
  }
  await client.end();
  return pg;
}

if (process.argv[1]?.endsWith("db.ts")) {
  const pg = await startDb();
  console.log(pg ? `PostgreSQL hazır: localhost:${port}` : "PostgreSQL zaten çalışıyor.");
  if (pg) for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => void pg.stop().then(() => process.exit(0)));
}
