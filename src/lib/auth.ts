import { hash, verify } from "@node-rs/argon2";
import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { db, t, type Exec } from "@/db/client";
import type { SessionUser } from "./command";
import { randomToken, sha256 } from "./crypto";
import { env } from "./env";
import { AppError } from "./errors";

// OWASP Password Storage: Argon2id, m=19 MiB, t=2, p=1
const ARGON = { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
export const hashPassword = (plain: string) => hash(plain, ARGON);
let dummy: Promise<string> | undefined;
/** Hesap yoksa da özet hesaplanır; yanıt süresinden e-postanın kayıtlı olduğu anlaşılmaz. */
export async function checkPassword(stored: string | null | undefined, plain: string) {
  const ok = await verify(stored ?? (await (dummy ??= hashPassword(randomToken()))), plain).catch(() => false);
  return Boolean(stored) && ok;
}

const SESSION_DAYS = 14;
export async function createSession(tx: Exec, userId: string, userAgent = "") {
  const token = randomToken();
  await tx.insert(t.sessions).values({
    userId, tokenHash: sha256(token), userAgent: userAgent.slice(0, 200), expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
  });
  return token;
}

export async function findSession(token: string): Promise<SessionUser | null> {
  const [row] = await db.select({
    sessionId: t.sessions.id, lastSeenAt: t.sessions.lastSeenAt,
    id: t.users.id, name: t.users.name, email: t.users.email, isAdmin: t.users.isAdmin,
  }).from(t.sessions).innerJoin(t.users, eq(t.users.id, t.sessions.userId))
    .where(and(eq(t.sessions.tokenHash, sha256(token)), gt(t.sessions.expiresAt, new Date()), eq(t.users.isActive, true)));
  if (!row) return null;
  const { lastSeenAt, ...user } = row;
  if (Date.now() - lastSeenAt.getTime() > 10 * 60_000) {
    await db.update(t.sessions).set({ lastSeenAt: new Date() }).where(eq(t.sessions.id, row.sessionId));
  }
  return user;
}

export const revokeSessions = (tx: Exec, userId: string, exceptId?: string) =>
  tx.delete(t.sessions).where(and(eq(t.sessions.userId, userId), exceptId ? ne(t.sessions.id, exceptId) : undefined));

type TokenKind = "activation" | "reset" | "magic";
const TTL: Record<TokenKind, number> = { activation: 7 * 86_400_000, reset: 3_600_000, magic: 1_800_000 };

/** Bağlantıdaki anahtar # sonrasında taşınır: sunucu günlüklerine ve Referer başlığına düşmez. */
export async function issueLink(tx: Exec, userId: string, kind: TokenKind, next = "", expiresAt?: Date) {
  const token = randomToken();
  await tx.delete(t.authTokens).where(and(eq(t.authTokens.userId, userId), eq(t.authTokens.kind, kind), isNull(t.authTokens.usedAt)));
  await tx.insert(t.authTokens).values({ userId, kind, tokenHash: sha256(token), expiresAt: expiresAt ?? new Date(Date.now() + TTL[kind]) });
  const page = kind === "magic" ? "giris/baglanti" : "giris/parola";
  return `${env.APP_URL}/${page}${next ? `?devam=${encodeURIComponent(next)}` : ""}#${token}`;
}

/** Tek kullanım, tek atomik UPDATE ile sağlanır: iki eş zamanlı istekten yalnızca biri satırı alır. */
export async function consumeToken(tx: Exec, token: string, kinds: TokenKind[]) {
  const [row] = await tx.update(t.authTokens).set({ usedAt: new Date() }).where(and(
    eq(t.authTokens.tokenHash, sha256(token)), isNull(t.authTokens.usedAt), gt(t.authTokens.expiresAt, new Date()),
    sql`${t.authTokens.kind} in (${sql.join(kinds.map((k) => sql`${k}`), sql`, `)})`,
  )).returning();
  if (!row) throw new AppError(400, "Bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeni bir bağlantı isteyin.");
  return row;
}
