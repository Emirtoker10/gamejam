import "./env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

/** Neon iki adres verir; şema değişikliği havuzsuz olanla yapılır. */
export async function runMigrations(url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL!) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try { await migrate(drizzle(client), { migrationsFolder: "src/db/migrations" }); } finally { await client.end(); }
}
if (process.argv[1]?.endsWith("migrate.ts")) {
  // Vercel'in deneme (preview) yayınları canlı veritabanının şemasına dokunmaz.
  if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") console.log("Deneme yayını: migrasyon atlandı.");
  else { await runMigrations(); console.log("Migrasyonlar uygulandı."); }
}
