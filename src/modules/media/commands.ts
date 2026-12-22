import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { t } from "@/db/client";
import { can, command, type UserCtx } from "@/lib/command";
import { badInput, conflict, notFound } from "@/lib/errors";
import { bool, file as fileInput, optText, optUuid, text, uuid } from "@/lib/input";
import { detect, removeFile, saveImage, saveUpload } from "@/lib/storage";
import { byComment, byEvent, byPost, jsonOf, membersOf, notify } from "../shared";

export const createPost = command({
  name: "posts.create", summary: "Fotoğraf/video paylaşır", access: { can: "media.post", event: byEvent }, limit: [60, 3600], maxBodyMb: 82,
  input: z.object({ eventId: uuid, file: fileInput, caption: optText(500), visibility: z.enum(["public", "event"]).default("event"), albumId: optUuid, users: jsonOf(z.array(uuid).max(20)).default([]), teams: jsonOf(z.array(uuid).max(10)).default([]) }),
  async run(ctx, { file, users, teams, ...input }) {
    const { tx } = ctx, { eventId } = input;
    const head = detect(Buffer.from(await file.slice(0, 16).arrayBuffer()));
    const isVideo = head?.mime.startsWith("video/") ?? false;
    const scope = input.visibility === "public" ? "public" as const : "event" as const;
    if (input.albumId && !(await tx.select().from(t.albums).where(and(eq(t.albums.id, input.albumId), eq(t.albums.eventId, eventId)))).length) throw notFound("Albüm");
    if (users.length) {
      const ok = new Set((await membersOf(tx, eventId, ["organizer", "instructor", "assistant", "jury", "participant"])).map((m) => m.id));
      if (users.some((u) => !ok.has(u))) throw badInput("Yalnızca etkinlik üyeleri etiketlenebilir.");
    }
    if (teams.length && (await tx.select().from(t.teams).where(and(eq(t.teams.eventId, eventId), inArray(t.teams.id, teams)))).length !== teams.length) throw badInput("Takım bulunamadı.");
    const main = await saveUpload(ctx, file, { rule: isVideo ? "video" : "image", scope, kind: "media", eventId, field: "file" });
    const thumb = isVideo ? null : await saveImage(ctx, Buffer.from(await file.arrayBuffer()), "kucuk", { rule: "image", scope, kind: "media-thumb", eventId, width: 640 });
    const [post] = await tx.insert(t.posts).values({ ...input, authorId: ctx.user.id, kind: isVideo ? "video" : "image", fileId: main.id, thumbFileId: thumb?.id ?? null }).returning();
    const tags = [...users.map((userId) => ({ postId: post!.id, userId })), ...teams.map((teamId) => ({ postId: post!.id, teamId }))];
    if (tags.length) await tx.insert(t.postTags).values(tags);
    await notify(tx, users.filter((u) => u !== ctx.user.id), { eventId, title: `${ctx.user.name} sizi bir paylaşımda etiketledi` });
    return { message: "Paylaşıldı.", postId: post!.id };
  },
});

const visible = { rule: "etkinlik üyesi, görünür paylaşım", event: byPost, check: async (ctx: UserCtx, i: { postId: string }) => {
  const [p] = await ctx.tx.select().from(t.posts).where(eq(t.posts.id, i.postId));
  return !p!.isHidden && can(ctx.tx, ctx.user, p!.eventId, "media.post");
} } as const;

export const toggleLike = command({
  name: "posts.like", summary: "Beğenir ya da beğeniyi geri alır", access: visible, log: false, limit: [300, 3600], input: z.object({ postId: uuid }),
  async run(ctx, input) {
    const gone = await ctx.tx.delete(t.likes).where(and(eq(t.likes.postId, input.postId), eq(t.likes.userId, ctx.user.id))).returning();
    if (!gone.length) await ctx.tx.insert(t.likes).values({ postId: input.postId, userId: ctx.user.id }).onConflictDoNothing();
    return {};
  },
});
export const addComment = command({
  name: "comments.add", summary: "Yorum yazar", access: visible, limit: [60, 3600], input: z.object({ postId: uuid, body: text(500) }),
  async run(ctx, input) { await ctx.tx.insert(t.comments).values({ ...input, authorId: ctx.user.id }); return { message: "Yorum eklendi." }; },
});
export const reportPost = command({
  name: "posts.report", summary: "Uygunsuz içeriği bildirir", access: visible, limit: [20, 3600], input: z.object({ postId: uuid, reason: text(500, 5) }),
  async run(ctx, input, { eventId }) {
    await ctx.tx.insert(t.reports).values({ ...input, reporterId: ctx.user.id });
    await notify(ctx.tx, (await membersOf(ctx.tx, eventId, ["organizer"])).map((o) => o.id), { eventId, title: "Bir paylaşım bildirildi", body: input.reason });
    return { message: "Bildiriminiz organizatörlere iletildi." };
  },
});
export const moderatePost = command({
  name: "posts.moderate", summary: "Paylaşımı gizler/gösterir ve açık bildirimleri kapatır", access: { can: "media.moderate", event: byPost }, onArchived: true, input: z.object({ postId: uuid, hide: bool }),
  async run(ctx, input) {
    await ctx.tx.update(t.posts).set({ isHidden: input.hide }).where(eq(t.posts.id, input.postId));
    await ctx.tx.update(t.reports).set({ resolvedAt: ctx.now }).where(and(eq(t.reports.postId, input.postId), isNull(t.reports.resolvedAt)));
    ctx.audit({ hide: input.hide });
    return { message: input.hide ? "Paylaşım gizlendi." : "Paylaşım görünür." };
  },
});
export const hideComment = command({ name: "comments.hide", summary: "Yorumu gizler", access: { can: "media.moderate", event: byComment }, onArchived: true, input: z.object({ commentId: uuid }), async run(ctx, i) { await ctx.tx.update(t.comments).set({ isHidden: true }).where(eq(t.comments.id, i.commentId)); return { message: "Yorum gizlendi." }; } });
export const deletePost = command({
  name: "posts.delete", summary: "Kendi paylaşımını siler", onArchived: true,
  access: { rule: "paylaşımın sahibi", event: byPost, check: async (ctx, i) => (await ctx.tx.select().from(t.posts).where(and(eq(t.posts.id, i.postId), eq(t.posts.authorId, ctx.user.id)))).length > 0 },
  input: z.object({ postId: uuid }),
  async run(ctx, input) {
    const [p] = await ctx.tx.delete(t.posts).where(eq(t.posts.id, input.postId)).returning();
    if (!p) throw conflict("Paylaşım zaten silinmiş.");
    for (const id of [p.fileId, p.thumbFileId]) if (id) await removeFile(ctx.tx, id);
    return { message: "Paylaşım silindi." };
  },
});
export const saveAlbum = command({ name: "albums.save", summary: "Albüm oluşturur", access: { can: "media.moderate", event: byEvent }, input: z.object({ eventId: uuid, title: text(80) }), async run(ctx, i) { await ctx.tx.insert(t.albums).values(i); return { message: "Albüm oluşturuldu." }; } });
