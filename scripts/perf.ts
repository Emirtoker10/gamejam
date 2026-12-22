import "./env";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import type { Exec } from "@/db/client";
import * as schema from "@/db/schema";
import { rankedApplications, type Filters } from "@/modules/applications/queries";

/** Yinelenebilir başarım testi (yaklaşık 1 dk). Çalışan üretim derlemesine karşı koşar: npm run build && npm start */
const base = process.env.APP_URL ?? "http://localhost:3000", SECONDS = 6, USERS = 25, LIMIT = 800;
const text = readFileSync(".data/demo-hesaplar.txt", "utf8"), password = process.env.SEED_PASSWORD || /parolası: (\S+)/.exec(text)![1]!;
const login = async (email: string) => { const r = await fetch(`${base}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ email, password, next: "" }) }); if (!r.ok) throw new Error(`Giriş ${r.status}`); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
const pct = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0;

async function load(name: string, urls: string[], cookie = "") {
  const times: number[] = []; let errors = 0, bytes = 0; const end = performance.now() + SECONDS * 1000;
  await Promise.all(Array.from({ length: USERS }, async (_, i) => { for (let k = i; performance.now() < end; k++) { const t0 = performance.now(); try { const r = await fetch(base + urls[k % urls.length]!, { headers: { cookie } }); const size = (await r.arrayBuffer()).byteLength; bytes += size; if (!r.ok) errors++; } catch { errors++; } times.push(performance.now() - t0); } }));
  times.sort((a, b) => a - b);
  return { name, n: times.length, rps: Math.round(times.length / SECONDS), p50: Math.round(pct(times, 0.5)), p95: Math.round(pct(times, 0.95)), p99: Math.round(pct(times, 0.99)), errors, kb: Math.round(bytes / times.length / 1024) };
}
const db = new Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const { rows: ev } = await db.query<{ id: string; slug: string; status: string; jam: boolean }>("select id, slug, status, now() between jam_starts_at and jam_ends_at as jam from events order by year desc");
const done = ev.find((e) => e.status === "archived")!, jam = ev.find((e) => e.jam)!, open = ev.find((e) => e.status === "published" && !e.jam)!;
const org = await login("organizator@ilmek.test"), member = await login("katilimci@ogr.ilmek.test");
const out = [
  await load("Ana sayfa", ["/"]), await load("Etkinlik ve arşiv sayfaları", [`/etkinlik/${open.slug}`, `/etkinlik/${done.slug}`, "/arsiv", "/oyunlar"]),
  await load("Katılımcı paneli", [`/panel/${jam.slug}`, `/panel/${jam.slug}/takim`, `/panel/${jam.slug}/egitimler`], member),
  await load("Başvuru listesi (organizatör)", [`/yonetim/${open.slug}/basvurular`, `/yonetim/${open.slug}/basvurular?sira=gno`], org), await load("Yönetim özeti", [`/yonetim/${jam.slug}`], org),
];

/* Büyük veri: 5.000 başvuru + 15.000 puan geri alınan bir transaction içinde eklenir; veritabanında iz kalmaz. */
await db.query("begin");
const N = 5000, people = Array.from({ length: N }, () => randomUUID()), apps = people.map(() => randomUUID());
await db.query("insert into users (id, name, email) select u, 'Yük '||u, u||'@yuk.test' from unnest($1::uuid[]) u", [people]);
await db.query(`insert into applications (id, event_id, user_id, full_name, student_no, phone, email, department_id, grade, gpa, category, consent_at, student_status, status)
  select a, $3, u, 'Yük '||n, (300000000 + n)::text, '0555 000 00 00', u||'@yuk.test', (select id from departments limit 1), n % 5, (n % 40) / 10.0, case when n % 3 = 0 then 'designer' else 'programmer' end::category, now(), 'verified', 'submitted' from unnest($1::uuid[], $2::uuid[]) with ordinality as x(a, u, n)`, [apps, people, open.id]);
await db.query(`insert into application_scores (application_id, reviewer_id, criterion_id, score) select a, (select id from users where email = 'organizator@ilmek.test'), c.id, 5 + (random() * 5)::int from unnest($1::uuid[]) a cross join criteria c where c.event_id = $2 and c.scope = 'application'`, [apps, open.id]);
await db.query("analyze applications; analyze application_scores");
const tx = drizzle(db, { schema }) as unknown as Exec, [event] = await tx.select().from(schema.events).where(eq(schema.events.id, open.id));
const timed = async (f: Partial<Filters>) => { const t: number[] = []; for (let i = 0; i < 7; i++) { const s = performance.now(), r = await rankedApplications(tx, event!, { page: 1, pageSize: 25, ...f }); if (!r.rows.length) throw new Error("Sorgu boş döndü"); t.push(performance.now() - s); } return Math.round(t.sort((a, b) => a - b)[3]!); };
const big = [["Puana göre sıralama, ilk sayfa", await timed({})], ["Puana göre sıralama, 150. sayfa", await timed({ page: 150 })], ["Öğrenci numarasıyla arama", await timed({ q: "300002500" })], ["Sınıf ve kategori süzgeci", await timed({ grade: "2", category: "designer" })]] as const;
await db.query("rollback"); await db.end();

const bad = [...out.filter((r) => r.errors || r.p95 > LIMIT), ...big.filter(([, ms]) => ms > 500)], md = `# Başarım testi\n\nTarih: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC. Makine: ${cpus()[0]!.model.trim()}, ${cpus().length} iş parçacığı, ${Math.round(totalmem() / 2 ** 30)} GB. Sunucu, veritabanı ve yük üreteci aynı makinede.\n\nHer senaryo: ${USERS} eş zamanlı kullanıcı, bekleme olmadan ${SECONDS} saniye. Kabul sınırı: hata yok, p95 en çok ${LIMIT} ms, liste sorgusu en çok 500 ms.\n\n| Senaryo | İstek | İstek/sn | p50 ms | p95 ms | p99 ms | Hata | Ort. KB |\n|---|--:|--:|--:|--:|--:|--:|--:|\n${out.map((r) => `| ${r.name} | ${r.n} | ${r.rps} | ${r.p50} | ${r.p95} | ${r.p99} | ${r.errors} | ${r.kb} |`).join("\n")}\n\n## ${N.toLocaleString("tr-TR")} başvuruyla başvuru listesi (uygulamanın kendi sorgusu, ortanca)\n\n| Sorgu | ms |\n|---|--:|\n${big.map(([n, v]) => `| ${n} | ${v} |`).join("\n")}\n\nSonuç: **${bad.length ? `sınırı aşan ${bad.length} senaryo` : "geçti"}**\n\nYinelemek için: \`npm run build\`, \`npm start\`, ayrı terminalde \`npm run test:perf\`.\n`;
mkdirSync("docs/raporlar", { recursive: true }); writeFileSync("docs/raporlar/basarim.md", md); console.log(md); process.exitCode = bad.length ? 1 : 0;
