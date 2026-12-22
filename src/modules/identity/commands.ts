import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { t, type Exec } from "@/db/client";
import { checkPassword, consumeToken, createSession, hashPassword, issueLink, revokeSessions } from "@/lib/auth";
import { command } from "@/lib/command";
import { AppError, badInput, notFound } from "@/lib/errors";
import { bool, email, optFile, optText, optUrl, password, text, uuid } from "@/lib/input";
import { queueMail } from "@/lib/mail";
import { clearLimit, hit } from "@/lib/rate-limit";
import { removeFile, saveUpload } from "@/lib/storage";

/** Yalnızca site içi yollar: açık yönlendirme (open redirect) engellenir. */
const next = z.string().max(300).default("").transform((v) => (/^\/(?![/\\])[\w\-/?=&.%]*$/.test(v) ? v : ""));
const byEmail = (address: string) => eq(sql`lower(${t.users.email})`, address);

export async function ensureUser(tx: Exec, address: string, name = "Ziyaretçi") {
  await tx.insert(t.users).values({ email: address, name }).onConflictDoNothing();
  const [user] = await tx.select().from(t.users).where(byEmail(address));
  return user!;
}

export const login = command({
  name: "auth.login", summary: "Parolayla giriş", access: "public", limit: [30, 900],
  input: z.object({ email, password: z.string().min(1, "Parolanızı yazın.").max(200), next }),
  async run(ctx, input) {
    await hit("login", input.email, 6, 900);
    const [user] = await ctx.tx.select().from(t.users).where(byEmail(input.email));
    const ok = await checkPassword(user?.passwordHash, input.password);
    if (!user || !ok || !user.isActive) throw new AppError(401, "E-posta ya da parola hatalı.");
    await clearLimit("login", input.email);
    ctx.setSession(await createSession(ctx.tx, user.id, ctx.userAgent));
    ctx.audit({ userId: user.id });
    return { redirect: input.next || "/panel" };
  },
});

export const requestLink = command({
  name: "auth.requestLink", summary: "Tek kullanımlık giriş bağlantısı ister", access: "public", limit: [20, 3600],
  input: z.object({ email, next }),
  async run(ctx, input) {
    await hit("magic", input.email, 5, 3600);
    const user = await ensureUser(ctx.tx, input.email);
    if (user.isActive) await queueMail(ctx.tx, { template: "magic", to: user.email, userId: user.id, link: await issueLink(ctx.tx, user.id, "magic", input.next) });
    return { message: "Adres geçerliyse giriş bağlantısı birkaç dakika içinde e-postanıza gelir." };
  },
});

export const consumeLink = command({
  name: "auth.consumeLink", summary: "Giriş bağlantısını kullanır", access: "public", limit: [30, 900],
  input: z.object({ token: z.string().min(20).max(100), next }),
  async run(ctx, input) {
    const { userId } = await consumeToken(ctx.tx, input.token, ["magic"]);
    const [user] = await ctx.tx.update(t.users).set({ emailVerifiedAt: ctx.now }).where(and(eq(t.users.id, userId), eq(t.users.isActive, true))).returning();
    if (!user) throw new AppError(403, "Hesap pasif durumda.");
    ctx.setSession(await createSession(ctx.tx, userId, ctx.userAgent));
    return { redirect: input.next || "/panel" };
  },
});

export const requestReset = command({
  name: "auth.requestReset", summary: "Parola sıfırlama bağlantısı ister", access: "public", limit: [20, 3600],
  input: z.object({ email }),
  async run(ctx, input) {
    await hit("reset", input.email, 5, 3600);
    const [user] = await ctx.tx.select().from(t.users).where(byEmail(input.email));
    if (user?.isActive) await queueMail(ctx.tx, { template: "reset", to: user.email, userId: user.id, vars: { ad: user.name }, link: await issueLink(ctx.tx, user.id, "reset") });
    return { message: "Bu adrese kayıtlı hesap varsa sıfırlama bağlantısı gönderildi." };
  },
});

export const setPassword = command({
  name: "auth.setPassword", summary: "Aktivasyon/sıfırlama bağlantısıyla parola belirler", access: "public", limit: [30, 900],
  input: z.object({ token: z.string().min(20).max(100), password, next }),
  async run(ctx, input) {
    const { userId } = await consumeToken(ctx.tx, input.token, ["activation", "reset"]);
    const [user] = await ctx.tx.update(t.users).set({ passwordHash: await hashPassword(input.password), emailVerifiedAt: ctx.now })
      .where(and(eq(t.users.id, userId), eq(t.users.isActive, true))).returning();
    if (!user) throw new AppError(403, "Hesap pasif durumda.");
    await revokeSessions(ctx.tx, userId);
    await clearLimit("login", user.email.toLowerCase());
    ctx.setSession(await createSession(ctx.tx, userId, ctx.userAgent));
    ctx.audit({ userId });
    return { redirect: input.next || "/panel" };
  },
});

export const changePassword = command({
  name: "auth.changePassword", summary: "Parola değiştirir, diğer oturumları kapatır", access: "user", limit: [10, 900],
  input: z.object({ current: z.string().max(200).default(""), password }),
  async run(ctx, input) {
    const [user] = await ctx.tx.select().from(t.users).where(eq(t.users.id, ctx.user.id));
    if (user!.passwordHash && !(await checkPassword(user!.passwordHash, input.current))) throw badInput("Mevcut parola hatalı.", { current: "Mevcut parola hatalı." });
    await ctx.tx.update(t.users).set({ passwordHash: await hashPassword(input.password) }).where(eq(t.users.id, ctx.user.id));
    await revokeSessions(ctx.tx, ctx.user.id, ctx.user.sessionId);
    return { message: "Parolanız değişti, diğer cihazlardaki oturumlar kapatıldı." };
  },
});

export const logout = command({
  name: "auth.logout", summary: "Oturumu kapatır", access: "user", input: z.object({}),
  async run(ctx) {
    await ctx.tx.delete(t.sessions).where(eq(t.sessions.id, ctx.user.sessionId));
    ctx.setSession(null);
    return { redirect: "/" };
  },
});

export const revokeSession = command({
  name: "auth.revokeSession", summary: "Kendi oturumlarından birini iptal eder", access: "user", input: z.object({ sessionId: uuid }),
  async run(ctx, input) {
    const [gone] = await ctx.tx.delete(t.sessions).where(and(eq(t.sessions.id, input.sessionId), eq(t.sessions.userId, ctx.user.id))).returning();
    if (!gone) throw notFound("Oturum");
    return { message: "Oturum kapatıldı." };
  },
});

export const updateProfile = command({
  name: "profile.update", summary: "Profil bilgilerini günceller", access: "user",
  input: z.object({ name: text(100, 2), phone: optText(30), title: optText(100), bio: optText(1000), githubUrl: optUrl, portfolioUrl: optUrl, avatar: optFile }),
  async run(ctx, { avatar, ...fields }) {
    const [before] = await ctx.tx.select({ avatar: t.users.avatarFileId }).from(t.users).where(eq(t.users.id, ctx.user.id));
    let avatarFileId = before!.avatar;
    if (avatar) avatarFileId = (await saveUpload(ctx, avatar, { rule: "image", scope: "public", kind: "avatar", width: 400, field: "avatar" })).id;
    await ctx.tx.update(t.users).set({ ...fields, avatarFileId }).where(eq(t.users.id, ctx.user.id));
    if (avatar && before!.avatar) await removeFile(ctx.tx, before!.avatar);
    return { message: "Profil kaydedildi." };
  },
});

/** KVKK silme: kimlik verisi temizlenir; puan, hakediş ve belge bütünlüğü için satır anonim olarak kalır. */
export async function anonymize(tx: Exec, userId: string) {
  const files = await tx.select({ id: t.applications.transcriptFileId }).from(t.applications).where(eq(t.applications.userId, userId));
  const [user] = await tx.select({ avatar: t.users.avatarFileId }).from(t.users).where(eq(t.users.id, userId));
  await tx.update(t.applications).set({
    fullName: "Silinmiş kullanıcı", email: "", phone: "", answers: {}, transcriptFileId: null,
    studentNo: sql`'silindi-' || left(${t.applications.id}::text, 8)`,
  }).where(eq(t.applications.userId, userId));
  await tx.update(t.users).set({
    name: "Silinmiş kullanıcı", email: `silindi-${userId}@invalid`, phone: null, bio: null, title: null, githubUrl: null, portfolioUrl: null,
    passwordHash: null, avatarFileId: null, isActive: false, isAdmin: false, anonymizedAt: new Date(),
  }).where(eq(t.users.id, userId));
  await revokeSessions(tx, userId);
  await tx.delete(t.emails).where(eq(t.emails.userId, userId));
  for (const id of [user?.avatar, ...files.map((f) => f.id)]) if (id) await removeFile(tx as Parameters<typeof removeFile>[0], id);
}

export const eraseAccount = command({
  name: "profile.erase", summary: "Kendi hesabını ve kişisel verilerini siler", access: "user", limit: [5, 3600],
  input: z.object({ confirm: z.literal("SİL", { error: "Onaylamak için SİL yazın." }) }),
  async run(ctx) {
    if (ctx.user.isAdmin) throw new AppError(409, "Yönetici hesabı önce yetkisini devretmelidir.");
    await anonymize(ctx.tx, ctx.user.id);
    ctx.setSession(null);
    return { redirect: "/" };
  },
});

/* ── Sistem yöneticisi ── */
export const createUser = command({
  name: "users.create", summary: "Hesap açar ve aktivasyon bağlantısı gönderir", access: "admin", input: z.object({ email, name: text(100, 2), isAdmin: bool }),
  async run(ctx, input) {
    const [user] = await ctx.tx.insert(t.users).values(input).returning();
    await queueMail(ctx.tx, { template: "account", to: user!.email, userId: user!.id, vars: { ad: user!.name }, link: await issueLink(ctx.tx, user!.id, "activation") });
    ctx.audit({ userId: user!.id, isAdmin: input.isAdmin });
    return { message: "Hesap açıldı, aktivasyon e-postası sıraya alındı." };
  },
});

export const setUserFlags = command({
  name: "users.setFlags", summary: "Hesabı etkinleştirir/pasifleştirir, yöneticilik verir/alır", access: "admin",
  input: z.object({ userId: uuid, isActive: bool, isAdmin: bool }),
  async run(ctx, { userId, ...flags }) {
    if (userId === ctx.user.id) throw badInput("Kendi hesabınızın durumunu değiştiremezsiniz.");
    const [user] = await ctx.tx.update(t.users).set(flags).where(and(eq(t.users.id, userId), sql`${t.users.anonymizedAt} is null`)).returning();
    if (!user) throw notFound("Kullanıcı");
    if (!flags.isActive) await revokeSessions(ctx.tx, userId);
    ctx.audit(flags);
    return { message: `${user.name} güncellendi.` };
  },
});

export const eraseUser = command({
  name: "users.erase", summary: "Bir kullanıcının kişisel verilerini siler (KVKK talebi)", access: "admin", input: z.object({ userId: uuid }),
  async run(ctx, input) {
    if (input.userId === ctx.user.id) throw badInput("Kendi hesabınızı buradan silemezsiniz.");
    await anonymize(ctx.tx, input.userId);
    return { message: "Kişisel veriler silindi." };
  },
});

export const saveFaculty = command({
  name: "lists.saveFaculty", summary: "Fakülte/yüksekokul ekler", access: "admin", input: z.object({ name: text(120, 3) }),
  async run(ctx, input) { await ctx.tx.insert(t.faculties).values(input); return { message: "Eklendi." }; },
});
export const saveDepartment = command({
  name: "lists.saveDepartment", summary: "Bölüm ekler", access: "admin", input: z.object({ facultyId: uuid, name: text(120, 3) }),
  async run(ctx, input) { await ctx.tx.insert(t.departments).values(input); return { message: "Eklendi." }; },
});
export const toggleDepartment = command({
  name: "lists.toggleDepartment", summary: "Bölümü başvuru formunda gösterir/gizler", access: "admin", input: z.object({ departmentId: uuid }),
  async run(ctx, input) { await ctx.tx.update(t.departments).set({ isActive: sql`not ${t.departments.isActive}` }).where(eq(t.departments.id, input.departmentId)); return {}; },
});

