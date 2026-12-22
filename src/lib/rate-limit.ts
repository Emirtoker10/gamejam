import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { AppError } from "./errors";
import { sha256 } from "./crypto";

/** Sabit pencereli sayaç, veritabanında atomik upsert ile tutulur; birden fazla sunucuda da doğru sayar. */
export async function hit(name: string, subject: string, limit: number, windowSec: number) {
  const key = `${name}:${sha256(subject).slice(0, 24)}`;
  const { rows } = await db.execute<{ count: number; wait: number }>(sql`
    insert into rate_limits (key, count, reset_at) values (${key}, 1, now() + make_interval(secs => ${windowSec}))
    on conflict (key) do update set
      count = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
      reset_at = case when rate_limits.reset_at < now() then now() + make_interval(secs => ${windowSec}) else rate_limits.reset_at end
    returning count, ceil(extract(epoch from reset_at - now()))::int as wait`);
  const row = rows[0]!;
  if (row.count > limit) throw new AppError(429, `Çok fazla deneme yapıldı. ${waitText(row.wait)} sonra tekrar deneyin.`);
}

export const clearLimit = (name: string, subject: string) =>
  db.execute(sql`delete from rate_limits where key = ${`${name}:${sha256(subject).slice(0, 24)}`}`);

const waitText = (sec: number) => (sec > 90 ? `${Math.ceil(sec / 60)} dakika` : `${Math.max(sec, 1)} saniye`);
