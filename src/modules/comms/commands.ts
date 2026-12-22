import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { t, type Tx } from "@/db/client";
import { command } from "@/lib/command";
import { env } from "@/lib/env";
import { conflict } from "@/lib/errors";
import { bool, optDateTime, text, uuid } from "@/lib/input";
import { queueMail } from "@/lib/mail";
import { EVENT_ROLES, type EventRole } from "@/lib/permissions";
import { byEmail, byEvent, byRow, getEvent, jsonOf, membersOf, notify } from "../shared";

export const saveAnnouncement = command({
  name: "announcements.save", summary: "Rol bazlı duyuru yayınlar ya da ileri tarihe planlar", access: { can: "event.manage", event: byEvent },
  input: z.object({ eventId: uuid, title: text(150), body: text(5000), audience: jsonOf(z.array(z.enum(EVENT_ROLES))).default([]), isPublic: bool, sendEmail: bool, publishAt: optDateTime }),
  async run(ctx, input) {
    if (!input.audience.length && !input.isPublic) throw conflict("En az bir alıcı rol seçin ya da duyuruyu herkese açın.");
    const publishAt = input.publishAt ?? ctx.now;
    const [row] = await ctx.tx.insert(t.announcements).values({ ...input, publishAt, authorId: ctx.user.id }).returning();
    if (publishAt <= ctx.now) await publishAnnouncement(ctx.tx, row!.id, ctx.now);
    return { message: publishAt <= ctx.now ? "Duyuru yayınlandı." : "Duyuru planlandı." };
  },
});

/** UPDATE … WHERE published_at IS NULL: iki işleyici aynı duyuruyu iki kez yayınlayamaz. */
export async function publishAnnouncement(tx: Tx, id: string, now: Date) {
  const [a] = await tx.update(t.announcements).set({ publishedAt: now }).where(and(eq(t.announcements.id, id), isNull(t.announcements.publishedAt))).returning();
  if (!a) return;
  const event = await getEvent(tx, a.eventId);
  const people = await membersOf(tx, a.eventId, a.audience as EventRole[]);
  await notify(tx, people.map((p) => p.id), { eventId: a.eventId, title: a.title, body: a.body.slice(0, 280), link: `/panel/${event.slug}/duyurular`, dedupeKey: `ann:${a.id}` });
  if (a.sendEmail) for (const p of people) {
    await queueMail(tx, { template: "announcement", to: p.email, userId: p.id, eventId: a.eventId, dedupeKey: `ann:${a.id}:${p.id}`, vars: { etkinlik: event.name, baslik: a.title, metin: a.body, adres: `${env.APP_URL}/panel/${event.slug}/duyurular` } });
  }
}
export const deleteAnnouncement = command({ name: "announcements.delete", summary: "Duyuruyu siler", access: { can: "event.manage", event: byRow(t.announcements) }, input: z.object({ id: uuid }), async run(ctx, i) { await ctx.tx.delete(t.announcements).where(eq(t.announcements.id, i.id)); return {}; } });

export const readAll = command({
  name: "notifications.readAll", summary: "Tüm bildirimleri okundu yapar", access: "user", log: false, input: z.object({}),
  async run(ctx) { await ctx.tx.update(t.notifications).set({ readAt: ctx.now }).where(and(eq(t.notifications.userId, ctx.user.id), isNull(t.notifications.readAt))); return {}; },
});

export const retryEmail = command({
  name: "emails.retry", summary: "Başarısız e-postayı yeniden sıraya alır", access: { can: "event.manage", event: byEmail }, onArchived: true, input: z.object({ emailId: uuid }),
  async run(ctx, input) {
    const [row] = await ctx.tx.update(t.emails).set({ status: "queued", attempts: 0, nextAttemptAt: ctx.now }).where(and(eq(t.emails.id, input.emailId), eq(t.emails.status, "failed"))).returning();
    if (!row) throw conflict("Yalnızca başarısız e-posta yeniden denenebilir.");
    return { message: "E-posta yeniden sıraya alındı." };
  },
});
