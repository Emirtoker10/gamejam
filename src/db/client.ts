import "server-only";
import { getTableName, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

const globalDb = globalThis as unknown as { __ilmekPool?: Pool };

const createPool = () => new Pool({
  connectionString: env.DATABASE_URL,
  max: process.env.VERCEL ? 5 : 20, // sunucusuz ortamda her örneğin kendi havuzu olur
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  // Neon'un havuzlu adresi (…-pooler…) bağlantı açılışında bu ayarı kabul etmez.
  ...(!env.DATABASE_URL.includes("-pooler.") && { statement_timeout: 20_000 }),
}).on("error", (e) => console.warn("Boştaki veritabanı bağlantısı kapandı:", e.message)); // dinleyici olmazsa süreç çöker; havuz yenisini açar

export const pool = (globalDb.__ilmekPool ??= createPool());

export const db: NodePgDatabase<typeof schema> = drizzle(pool, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Hem doğrudan bağlantıyı hem transaction'ı kabul eden sorgu yürütücüsü. */
export type Exec = Db | Tx;
/** Havuzda paralel, transaction içinde sıralı çalıştırır: tek bağlantıda eş zamanlı sorgu gönderilmez. (Drizzle sorguları tembeldir.) */
export async function gather<T extends readonly PromiseLike<unknown>[]>(tx: Exec, queries: readonly [...T]): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }> {
  if (tx === db) return Promise.all(queries) as Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }>;
  const out: unknown[] = [];
  for (const q of queries) out.push(await q);
  return out as { -readonly [K in keyof T]: Awaited<T[K]> };
}
export * as t from "./schema";

/**
 * İlişkili alt sorgularda dış tablonun sütunu. Drizzle tek tablolu select listesinde tablo adını düşürür;
 * `where x.event_id = "id"` o zaman içteki tabloya bağlanır. Bu yardımcı sütunu her zaman "tablo"."sütun" yazar.
 */
export const ref = (column: PgColumn) => sql`${sql.identifier(getTableName(column.table))}.${sql.identifier(column.name)}`;
