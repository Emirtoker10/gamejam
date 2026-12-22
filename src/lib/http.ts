import "server-only";
import { cookies } from "next/headers";
import type { SessionUser } from "./command";
import { env } from "./env";
import { AppError, toAppError } from "./errors";
import { clientIp, cookieName, cookieOptions, currentUser } from "./session";

/** Merkezi hata yanıtı: beklenmeyen hatanın ayrıntısı kullanıcıya da sorgu parametreleri günlüğe de yazılmaz. */
export function errorResponse(error: unknown) {
  const known = toAppError(error);
  if (known) return Response.json({ error: known.message, fields: known.fields }, { status: known.status, headers: { "cache-control": "no-store" } });
  const id = crypto.randomUUID().slice(0, 8);
  const cause = (error as { cause?: { code?: string; message?: string } })?.cause;
  console.error(`[hata ${id}]`, cause?.code ?? "", cause?.message ?? (error as Error)?.name, (error as Error)?.stack?.split("\n").slice(1, 5).join("\n"));
  return Response.json({ error: `Beklenmeyen bir hata oluştu. Destek için kod: ${id}` }, { status: 500 });
}

/** CSRF: durum değiştiren her istek aynı kökenden gelmeli (SameSite=Lax çereze ek ikinci katman). */
export function assertSameOrigin(req: Request) {
  const site = req.headers.get("sec-fetch-site"), origin = req.headers.get("origin");
  const allowed = [new URL(env.APP_URL).origin, ...(env.APP_ENV === "production" ? [] : [`http://${req.headers.get("host")}`])];
  if ((origin && !allowed.includes(origin)) || (!origin && site !== "same-origin")) throw new AppError(403, "İstek kaynağı doğrulanamadı.");
}

export async function caller(req: Request) {
  const jar = await cookies();
  return {
    user: await currentUser(), ip: clientIp(req.headers), userAgent: req.headers.get("user-agent") ?? "",
    setSession: (token: string | null) => { if (token) jar.set(cookieName(), token, cookieOptions()); else jar.delete({ name: cookieName(), path: "/", secure: cookieOptions().secure }); },
  };
}

type Handler<P> = (req: Request, params: P, user: SessionUser | null) => Promise<Response>;
export const route = <P>(fn: Handler<P>) => async (req: Request, ctx: { params: Promise<P> }) => {
  try { return await fn(req, await ctx.params, await currentUser()); } catch (error) { return errorResponse(error); }
};

export const attachment = (name: string, inline = false) => `${inline ? "inline" : "attachment"}; filename="${name.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`;
