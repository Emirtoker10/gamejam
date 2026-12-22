import { eq, or } from "drizzle-orm";
import { t, type Exec } from "@/db/client";
import { can, type SessionUser } from "@/lib/command";
import { deadlineFor, juryVersions } from "../jam/commands";
import { isTeamMember } from "../teams/commands";

type FileRow = typeof t.files.$inferSelect;

/** Dosya okuma kararının tek adresi. Bilinmeyen özel dosya türü varsayılan olarak kapalıdır. */
export async function canReadFile(tx: Exec, user: SessionUser | null, file: FileRow): Promise<boolean> {
  if (file.kind === "media" || file.kind === "media-thumb") {
    const [post] = await tx.select().from(t.posts).where(or(eq(t.posts.fileId, file.id), eq(t.posts.thumbFileId, file.id)));
    if (!post) return false;
    if (post.isHidden) return post.authorId === user?.id || can(tx, user, post.eventId, "media.moderate");
    return post.visibility === "public" || can(tx, user, post.eventId, "event.view");
  }
  if (file.scope === "public") return true;
  if (!user || !file.eventId) return false;
  switch (file.kind) {
    case "transcript": return file.ownerId === user.id || can(tx, user, file.eventId, "applications.review");
    case "material": return can(tx, user, file.eventId, "event.view");
    default: return false;
  }
}

/** Oyun sürümü: yayınlanan oyun herkese; öncesinde takım, organizatör ve süre bitince yalnızca jüri sürümü jüriye. */
export async function canReadVersion(tx: Exec, user: SessionUser | null, versionId: string) {
  const [row] = await tx.select().from(t.gameVersions).innerJoin(t.games, eq(t.games.id, t.gameVersions.gameId)).innerJoin(t.teams, eq(t.teams.id, t.games.teamId)).innerJoin(t.events, eq(t.events.id, t.games.eventId)).where(eq(t.gameVersions.id, versionId));
  if (!row) return null;
  const isJuryVersion = (await juryVersions(tx, [row.games.id])).get(row.games.id)?.id === versionId;
  if (row.games.status === "published" && isJuryVersion) return row;
  if (!user) return null;
  if (await isTeamMember(tx, row.teams.id, user.id)) return row;
  if (await can(tx, user, row.events.id, "jam.manage")) return row;
  const end = deadlineFor(row.events, row.teams);
  return isJuryVersion && end && end < new Date() && (await can(tx, user, row.events.id, "jury.score")) ? row : null;
}
