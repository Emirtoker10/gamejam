import { readFileSync } from "node:fs";
import { commands } from "@/modules/registry";

const seenForms = new Set<string>(), formBad = new Map<string, string>();
function checkForms(html: string, url: string) {
  for (const m of html.matchAll(/<form[^>]*action="\/api\/v1\/([a-zA-Z]+)\/([a-zA-Z]+)"[^>]*>([\s\S]*?)<\/form>/g)) {
    const name = `${m[1]}.${m[2]}`, shape = (commands.get(name) as any)?.input?.shape; seenForms.add(name);
    if (!shape) { formBad.set(`${name} bilinmeyen işlem`, url); continue; }
    const names = new Set([...m[3]!.matchAll(/<(?:input|select|textarea)\b[^>]*?\sname="([^"]+)"/g)].map((x) => x[1]!)), roots = new Set([...names].map((n) => n.split(".")[0]!.replace("[]", "")));
    for (const n of roots) if (!(n in shape)) formBad.set(`${name}: ekrandaki "${n}" alanını sunucu tanımıyor`, url);
    for (const [k, s] of Object.entries<any>(shape)) if (!roots.has(k)) formBad.set(`${name}: sunucunun ${s.safeParse(undefined).success ? "isteğe bağlı" : "ZORUNLU"} "${k}" alanı ekranda yok`, url);
    for (const x of m[3]!.matchAll(/<select\b[^>]*?\sname="([^".\[]+)"[^>]*>([\s\S]*?)<\/select>/g)) for (const o of x[2]!.matchAll(/<option[^>]*\svalue="([^"]*)"/g)) if (o[1] && shape[x[1]!] && !shape[x[1]!].safeParse(o[1]).success) formBad.set(`${name}: ${x[1]} seçeneği "${o[1]}" reddediliyor`, url);
  }
}

/** Her demo rolüyle giriş yapıp sayfalardaki tüm iç bağlantıları gezer; 5xx, akış içi hata ve beklenmeyen 4xx bildirir. Yalnızca GET. */
const base = process.env.APP_URL ?? "http://localhost:3000", text = readFileSync(".data/demo-hesaplar.txt", "utf8");
const password = /parolası: (\S+)/.exec(text)![1]!, accounts: (string | null)[] = [null, ...(text.match(/\S+@\S+/g) ?? [])], deadline = Date.now() + 50_000;
const bad: string[] = [], slow: [number, string][] = []; let total = 0;
async function walk(email: string | null) {
  let cookie = "";
  if (email) {
    const res = await fetch(`${base}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ email, password, next: "" }) });
    if (!res.ok) { bad.push(`${email} giriş ${res.status} ${await res.text()}`); return; }
    cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  }
  const seen = new Set(["/", ...(email ? ["/panel"] : [])]), queue = [...seen], per = new Map<string, number>();
  const visit = async (url: string) => { if (Date.now() > deadline) { bad.push(`süre doldu: ${email} ${queue.length} sayfa kaldı`); queue.length = 0; return; }
    const t0 = performance.now(), res = await fetch(base + url, { headers: { cookie }, redirect: "manual" }), body = await res.text(), ms = performance.now() - t0; total++; checkForms(body, url); slow.push([ms, `${email ?? "ziyaretçi"} ${url}`]);
    const digest = [...body.matchAll(/data-dgst="([^"]+)"/g)].map((m) => m[1]!).filter((d) => !d.startsWith("NEXT_"));
    if (res.status >= 400 || digest.length) bad.push(`${res.status} ${email ?? "ziyaretçi"} ${url} ${digest.join()}`);
    const next = [...body.matchAll(/href="(\/[^"#]*)/g)].map((m) => m[1]!.replaceAll("&amp;", "&")); if (res.headers.get("location")) next.push(res.headers.get("location")!.replace(base, ""));
    for (const n of next) { if (n.startsWith("/_next") || n.startsWith("//") || seen.has(n)) continue; const shape = n.replace(/[0-9a-f-]{36}/g, ":id").replace(/\?.*/, "?"), k = per.get(shape) ?? 0; if (k >= 3) continue; per.set(shape, k + 1); seen.add(n); queue.push(n); }
  };
  while (queue.length) await Promise.all(queue.splice(0, 3).map(visit));
}
await Promise.all(accounts.map(walk));
console.log(`${total} sayfa gezildi, ${bad.length} sorun`); bad.slice(0, 60).forEach((b) => console.log(" ", b));
console.log(`${seenForms.size} işlemin formu görüldü, ${formBad.size} fark`); for (const [k, u] of formBad) console.log("  ", k, "→", u);
console.log("Formu görülmeyen:", [...commands.keys()].filter((c) => !seenForms.has(c)).join(", "));
console.log("En yavaşlar:"); slow.sort((a, b) => b[0] - a[0]).slice(0, 6).forEach(([ms, u]) => console.log(`  ${Math.round(ms)} ms ${u}`));
process.exit(bad.length ? 1 : 0);
