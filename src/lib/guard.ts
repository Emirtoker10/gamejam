import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db/client";
import { eventBySlug } from "@/modules/events/queries";
import { rolesOf } from "./command";
import { roleCan, type Permission } from "./permissions";
import { currentUser, requireUser } from "./session";

const load = cache(async (slug: string) => {
  const found = await eventBySlug(slug);
  if (!found) return null;
  const user = await currentUser();
  const roles = user ? await rolesOf(db, user.id, found.event.id) : [];
  return { ...found, roles };
});

/** Sayfa yetkisi: her sayfa bunu kendisi çağırır (yerleşim bileşenine güvenilmez). Yetkisiz kişi sayfanın varlığını da öğrenmez. */
export async function eventPage(slug: string, permission: Permission) {
  const user = await requireUser();
  const found = await load(slug);
  if (!found || !roleCan(found.roles, user.isAdmin, permission)) notFound();
  return { ...found, user, can: (p: Permission) => roleCan(found.roles, user.isAdmin, p), locked: found.event.status === "archived" };
}

/** Genel sayfa: taslak yalnızca yöneticilere ön izleme olarak açılır. */
export async function publicPage(slug: string) {
  const found = await load(slug);
  const user = await currentUser();
  if (!found) notFound();
  const manager = roleCan(found.roles, user?.isAdmin ?? false, "event.manage");
  if (found.event.status === "draft" && !manager) notFound();
  return { ...found, user, manager, preview: found.event.status === "draft" };
}

export async function adminPage() {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/panel");
  return user;
}
