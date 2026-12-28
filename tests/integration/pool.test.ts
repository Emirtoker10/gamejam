import { expect, it } from "vitest";
import { pool } from "@/db/client";

it("veritabanı boştaki bağlantıyı kapatınca süreç çökmez, sonraki sorgu çalışır", async () => {
  const [a, b] = await Promise.all([pool.connect(), pool.connect()]);
  const { rows: [{ pid }] } = await a.query("select pg_backend_pid() pid");
  a.release();
  await b.query("select pg_terminate_backend($1)", [pid]);
  await expect.poll(() => pool.idleCount).toBe(0);
  b.release();
  expect((await pool.query("select 1 ok")).rows[0].ok).toBe(1);
});
