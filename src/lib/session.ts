import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { findSession } from "./auth";
import { env, isHttps } from "./env";

export const cookieName = () => (isHttps() ? "__Host-ilmek" : "ilmek");
export const cookieOptions = () => ({ httpOnly: true, sameSite: "lax" as const, secure: isHttps(), path: "/", maxAge: 14 * 86_400 });

export const currentUser = cache(async () => {
  const token = (await cookies()).get(cookieName())?.value;
  return token ? findSession(token) : null;
});

export async function requireUser() {
  const user = await currentUser();
  if (user) return user;
  const path = (await headers()).get("x-path") ?? "";
  redirect(`/giris${path ? `?devam=${encodeURIComponent(path)}` : ""}`);
}

export function clientIp(h: Headers) {
  // Vekil arkasında olunmadığı sürece X-Forwarded-For istemci tarafından uydurulabilir, dikkate alınmaz.
  if (env.TRUST_PROXY !== "1") return "direct";
  return h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}
