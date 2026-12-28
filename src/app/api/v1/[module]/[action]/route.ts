import { execute } from "@/lib/command";
import { nudge } from "@/lib/background";
import { env } from "@/lib/env";
import { AppError, notFound } from "@/lib/errors";
import { assertSameOrigin, caller, errorResponse } from "@/lib/http";
import { commands } from "@/modules/registry";

const MB = 1024 * 1024;

/** Gövdeyi okurken sayar: Content-Length yalan söylese de sınır aşılınca okuma kesilir. */
function limited(req: Request, max: number) {
  let size = 0;
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > max) controller.error(new AppError(413, `Gönderi en fazla ${Math.round(max / MB)} MB olabilir.`)); else controller.enqueue(chunk);
    },
  });
  return new Response(req.body?.pipeThrough(counter), { headers: { "content-type": req.headers.get("content-type") ?? "" } });
}

async function readInput(req: Request, max: number): Promise<Record<string, unknown>> {
  if (Number(req.headers.get("content-length") ?? 0) > max) throw new AppError(413, `Gönderi en fazla ${Math.round(max / MB)} MB olabilir.`);
  const type = req.headers.get("content-type") ?? "";
  const body = limited(req, max);
  try {
    if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) return Object.fromEntries(await body.formData());
    const json: unknown = await body.json();
    if (json && typeof json === "object" && !Array.isArray(json)) return json as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if ((error as { cause?: unknown }).cause instanceof AppError) throw (error as { cause: AppError }).cause;
  }
  throw new AppError(400, "İstek gövdesi okunamadı.");
}

export async function POST(req: Request, ctx: { params: Promise<{ module: string; action: string }> }) {
  try {
    const { module, action } = await ctx.params;
    const command = commands.get(`${module}.${action}`);
    if (!command) throw notFound("İşlem");
    assertSameOrigin(req);
    const who = await caller(req);
    // Oturumsuz istek, büyük gövde okunmadan reddedilir.
    if (command.access !== "public" && !who.user) throw new AppError(401, "Oturumunuz kapanmış. Yeniden giriş yapın.");
    const input = await readInput(req, Math.min(command.maxBodyMb ?? 1, env.MAX_UPLOAD_MB + 5) * MB);
    const result = await execute(command, input, who);
    nudge(true);
    return Response.json(result ?? {}, { headers: { "cache-control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
