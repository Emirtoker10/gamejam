import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

/** .env yoksa örnekten üretir (rastgele APP_SECRET ile) ve sürece yükler. */
export function loadEnv() {
  if (!process.env.DATABASE_URL && !existsSync(".env")) {
    const body = readFileSync(".env.example", "utf8").replace(/^APP_SECRET=$/m, `APP_SECRET=${randomBytes(48).toString("base64url")}`);
    writeFileSync(".env", body);
    console.log(".env oluşturuldu (APP_SECRET rastgele üretildi).");
  }
  if (existsSync(".env")) process.loadEnvFile(".env");
}
loadEnv();
