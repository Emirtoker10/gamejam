import "./env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

export async function runMigrations(url = process.env.DATABASE_URL!) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try { await migrate(drizzle(client), { migrationsFolder: "src/db/migrations" }); } finally { await client.end(); }
}
if (process.argv[1]?.endsWith("migrate.ts")) { await runMigrations(); console.log("Migrasyonlar uygulandı."); }
