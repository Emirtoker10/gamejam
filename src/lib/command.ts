import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, t, type Exec, type Tx } from "@/db/client";
import { invalidate } from "./cache";
import { AppError, forbidden, notFound, toAppError, unauthenticated } from "./errors";
import { roleCan, type EventRole, type Permission } from "./permissions";
import { hit } from "./rate-limit";

export type SessionUser = { id: string; name: string; email: string; isAdmin: boolean; sessionId: string };

export type Ctx = {
  tx: Tx;
  user: SessionUser | null;
  ip: string;
  userAgent: string;
  now: Date;
  /** Olay kaydına eklenecek ayrıntı (kişisel/gizli veri konmaz). */
  audit: (data: Record<string, unknown>) => void;
  /** Transaction geri alınırsa çalışır (ör. diske yazılmış dosyayı silmek). */
  onRollback: (fn: () => Promise<unknown>) => void;
  /** HTTP katmanının uygulayacağı oturum çerezi değişikliği. */
  setSession: (token: string | null) => void;
};
export type UserCtx = Ctx & { user: SessionUser };

type Resolver<I> = (tx: Exec, input: I) => Promise<string>;
/**
 * Her komut erişim kuralını bildirmek zorundadır. Etkinlik kimliği istemciden değil,
 * işlem yapılan kaynaktan çözülür; böylece başka etkinliğin kaydına (IDOR/BOLA) erişilemez.
 */
export type Access<I> =
  | "public" | "user" | "admin"
  | { can: Permission; event: Resolver<I> }
  | { rule: string; event: Resolver<I>; check: (ctx: UserCtx, input: I) => Promise<boolean> };

type Definition<S extends z.ZodType, R> = {
  name: string;
  summary: string;
  input: S;
  access: Access<z.output<S>>;
  /** [istek, saniye] — kullanıcı ya da IP başına */
  limit?: [number, number];
  /** Arşivlenmiş etkinlikte de çalışabilir mi? Varsayılan: hayır. */
  onArchived?: boolean;
  /** false: olay kaydı tutulmaz (çok sık ve önemsiz işlemler). */
  log?: boolean;
  maxBodyMb?: number;
  run: (ctx: UserCtx, input: z.output<S>, scope: { eventId: string }) => Promise<R>;
};
export type Command = Definition<z.ZodType, unknown>;

export function command<S extends z.ZodType, R>(definition: Definition<S, R>) {
  return definition;
}

export async function rolesOf(tx: Exec, userId: string, eventId: string): Promise<EventRole[]> {
  const rows = await tx.select({ role: t.eventMembers.role }).from(t.eventMembers).where(and(
    eq(t.eventMembers.userId, userId), eq(t.eventMembers.eventId, eventId), eq(t.eventMembers.isActive, true)));
  return rows.map((r) => r.role);
}

export async function can(tx: Exec, user: SessionUser | null, eventId: string, permission: Permission) {
  if (!user) return false;
  return roleCan(await rolesOf(tx, user.id, eventId), user.isAdmin, permission);
}

export async function requireCan(tx: Exec, user: SessionUser | null, eventId: string, permission: Permission): Promise<SessionUser> {
  if (!user) throw unauthenticated();
  if (!(await can(tx, user, eventId, permission))) throw forbidden();
  return user;
}

export type Caller = { user: SessionUser | null; ip?: string; userAgent?: string; setSession?: (token: string | null) => void };

/** Tüm yazma işlemlerinin tek giriş kapısı: hız sınırı → doğrulama → yetki → transaction → olay kaydı. */
export async function execute<S extends z.ZodType, R>(def: Definition<S, R>, rawInput: z.input<S>, caller: Caller): Promise<R> {
  const { user, ip = "local", userAgent = "" } = caller;
  if (def.access !== "public" && !user) throw unauthenticated();
  if (def.limit) await hit(def.name, user?.id ?? ip, ...def.limit);

  const parsed = def.input.safeParse(rawInput);
  if (!parsed.success) throw validationError(parsed.error);
  const input = parsed.data;

  const undo: (() => Promise<unknown>)[] = [];
  let eventId = "";
  try {
    const output = await db.transaction(async (tx) => {
      const extra: Record<string, unknown> = {};
      const ctx = {
        tx, user, ip, userAgent, now: new Date(),
        audit: (data) => void Object.assign(extra, data),
        onRollback: (fn) => void undo.push(fn),
        setSession: caller.setSession ?? (() => {}),
      } as UserCtx;

      if (def.access === "admin") {
        if (!user!.isAdmin) throw forbidden();
      } else if (typeof def.access === "object") {
        eventId = await def.access.event(tx, input);
        const allowed = "can" in def.access ? await can(tx, user, eventId, def.access.can) : await def.access.check(ctx, input);
        if (!allowed) throw forbidden();
        if (!def.onArchived) await assertNotArchived(tx, eventId);
      }

      const result = await def.run(ctx, input, { eventId });
      if (def.log !== false) {
        const entityId = Object.entries(input as Record<string, unknown>).find(([k, v]) => k.endsWith("Id") && typeof v === "string")?.[1];
        await tx.insert(t.auditLogs).values({
          actorId: user?.id ?? null, eventId: eventId || null, action: def.name,
          entityId: (entityId as string | undefined) ?? null, data: extra,
        });
      }
      return result;
    });
    if (eventId) invalidate(`event:${eventId}`);
    return output;
  } catch (error) {
    await Promise.allSettled(undo.map((fn) => fn()));
    throw toAppError(error) ?? error;
  }
}

async function assertNotArchived(tx: Exec, eventId: string) {
  const [event] = await tx.select({ status: t.events.status }).from(t.events).where(eq(t.events.id, eventId));
  if (!event) throw notFound("Etkinlik");
  if (event.status === "archived") throw new AppError(409, "Etkinlik arşivlendi; kayıtları artık değiştirilemez.");
}

export function validationError(error: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join(".") || "_"] ??= issue.message;
  return new AppError(422, "Lütfen işaretli alanları kontrol edin.", fields);
}
