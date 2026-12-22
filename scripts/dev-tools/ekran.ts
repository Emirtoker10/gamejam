import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

/** Ekran görüntüleri: tsx scripts/dev-tools/ekran.ts <klasör> <rol|ziyaretci>:<yol>[:mobil][:acik|:koyu] … */
const [out = ".data/ekran", ...specs] = process.argv.slice(2), base = process.env.APP_URL ?? "http://localhost:3000";
const text = readFileSync(".data/demo-hesaplar.txt", "utf8"), password = /parolası: (\S+)/.exec(text)![1]!, mails = text.match(/\S+@\S+/g)!;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "msedge" }), roles = [...new Set(specs.map((s) => s.split(":")[0]!))], states = new Map<string, Awaited<ReturnType<Awaited<ReturnType<typeof browser.newContext>>["storageState"]>>>();
await Promise.all(roles.filter((r) => r !== "ziyaretci").map(async (r) => { const c = await browser.newContext(); const res = await c.request.post(`${base}/api/v1/auth/login`, { headers: { origin: base }, data: { email: mails.find((m) => m.startsWith(`${r}@`)), password, next: "" } }); if (!res.ok()) throw new Error(`${r}: ${res.status()}`); states.set(r, await c.storageState()); await c.close(); }));
const jobs = specs.map((s, i) => ({ s, i }));
await Promise.all(Array.from({ length: 4 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) {
  const [role, path, ...flags] = j.s.split(":"), mobile = flags.includes("mobil");
  const c = await browser.newContext({ storageState: states.get(role!), viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 850 }, reducedMotion: "reduce", colorScheme: flags.includes("acik") ? "light" : "dark" });
  const p = await c.newPage(), errors: string[] = []; p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + path!, { waitUntil: "networkidle" });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const name = `${String(j.i + 1).padStart(2, "0")}-${role}${path!.replace(/[^a-z0-9]+/gi, "-")}${mobile ? "mobil" : ""}.png`.slice(-90);
  await p.screenshot({ path: `${out}/${name}`, fullPage: true, clip: { x: 0, y: 0, width: mobile ? 390 : 1280, height: Math.min(mobile ? 1900 : 1700, await p.evaluate(() => document.documentElement.scrollHeight)) } });
  console.log(name, wide > 0 ? `TAŞMA ${wide}px` : "", errors.join(" | ").slice(0, 300)); await c.close();
} }));
await browser.close();
