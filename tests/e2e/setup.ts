import { mkdirSync } from "node:fs";
import { request, type FullConfig } from "@playwright/test";
import { ACCOUNTS, PASSWORD, stateOf } from "./yardimci";

/** Roller bir kez giriş yapar; testler oturumu dosyadan alır. */
export default async function setup(config: FullConfig) {
  const baseURL = config.projects[0]!.use.baseURL!; mkdirSync(".data/e2e", { recursive: true });
  await Promise.all(Object.entries(ACCOUNTS).map(async ([role, email]) => { const c = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } }), r = await c.post("/api/v1/auth/login", { data: { email, password: PASSWORD, next: "" } }); if (!r.ok()) throw new Error(`${role}: ${await r.text()}`); await c.storageState({ path: stateOf(role) }); await c.dispose(); }));
}
