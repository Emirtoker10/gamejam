import { readdirSync, readFileSync } from "node:fs";
import type { APIRequestContext } from "@playwright/test";
import { Client } from "pg";
import { ZipFile } from "yazl";

export const PASSWORD = "e2e-yalnizca-test-parolasi", ORIGIN = "http://localhost:3100";
export const ACCOUNTS = { yonetici: "yonetici@ilmek.test", organizator: "organizator@ilmek.test", egitmen: "egitmen@ilmek.test", juri: "juri@ilmek.test", katilimci: "katilimci@ogr.ilmek.test", aday: "aday@ogr.ilmek.test" };
export const stateOf = (role: string) => `.data/e2e/${role}.json`;
export const as = (role: keyof typeof ACCOUNTS) => ({ storageState: stateOf(role) });
export async function sql<T = Record<string, string>>(text: string, args: unknown[] = []) { const u = new URL(process.env.DATABASE_URL!); u.pathname = "/ilmek_e2e"; const c = new Client({ connectionString: u.toString() }); await c.connect(); try { return (await c.query(text, args)).rows as T[]; } finally { await c.end(); } }
export const api = (r: APIRequestContext, name: string, data: Record<string, unknown>, origin = ORIGIN) => r.post(`/api/v1/${name.replace(".", "/")}`, { data, headers: { origin } });
export const PDF = { name: "transkript.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") };
export async function zip(files: Record<string, string>) { const z = new ZipFile(), parts: Buffer[] = []; for (const [n, b] of Object.entries(files)) z.addBuffer(Buffer.from(b), n); z.end(); for await (const d of z.outputStream) parts.push(d as Buffer); return Buffer.concat(parts); }
/** Giden e-postalar test ortamında dosyaya yazılır; alıcının son bağlantısını bekler. */
export async function mailLink(to: string) {
  for (let i = 0; i < 40; i++) { const dir = ".data/e2e/mail"; let hit = ""; try { for (const f of readdirSync(dir).sort()) { const m = readFileSync(`${dir}/${f}`, "utf8"); if (m.includes(`To: ${to}`)) hit = /http\S+#\S+/.exec(m)?.[0] ?? hit; } } catch { /* klasör henüz yok */ } if (hit) return hit; await new Promise((r) => setTimeout(r, 400)); }
  throw new Error(`E-posta gelmedi: ${to}`);
}
export const jam = async () => (await sql<{ id: string; slug: string }>("select id, slug from events where now() between jam_starts_at and jam_ends_at"))[0]!;
export const open = async () => (await sql<{ id: string; slug: string }>("select id, slug from events where status = 'published' and now() between apply_opens_at and apply_closes_at"))[0]!;
export const archived = async () => (await sql<{ id: string; slug: string }>("select id, slug from events where status = 'archived' order by year desc"))[0]!;
