import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db, t, ref } from "@/db/client";

export const activeMembers = (eventId: string) => db.select({ teamId: t.teamMembers.teamId, userId: t.users.id, name: t.users.name, category: t.teamMembers.category, duty: t.teamMembers.duty }).from(t.teamMembers)
  .innerJoin(t.users, eq(t.users.id, t.teamMembers.userId)).where(and(eq(t.teamMembers.eventId, eventId), isNull(t.teamMembers.leftAt))).orderBy(asc(t.teamMembers.category), asc(t.users.name));

export async function myTeam(eventId: string, userId: string) {
  const [row] = await db.select({ id: t.teamMembers.teamId }).from(t.teamMembers).where(and(eq(t.teamMembers.eventId, eventId), eq(t.teamMembers.userId, userId), isNull(t.teamMembers.leftAt)));
  return row?.id ?? null;
}

/** Takım alanı. Yaratıcı girdiler yalnızca bu takımın üyelerininkiler olarak döner. */
export async function teamSpace(teamId: string) {
  const [team] = await db.select().from(t.teams).where(eq(t.teams.id, teamId));
  if (!team) return null;
  const [members, tasks, devlogs, support, inputs, game] = await Promise.all([
    activeMembers(team.eventId).then((r) => r.filter((m) => m.teamId === teamId)),
    db.select({ task: t.teamTasks, assignee: t.users.name }).from(t.teamTasks).leftJoin(t.users, eq(t.users.id, t.teamTasks.assigneeId)).where(eq(t.teamTasks.teamId, teamId)).orderBy(asc(t.teamTasks.createdAt)),
    db.select({ d: t.devlogs, author: t.users.name }).from(t.devlogs).leftJoin(t.users, eq(t.users.id, t.devlogs.authorId)).where(eq(t.devlogs.teamId, teamId)).orderBy(desc(t.devlogs.createdAt)).limit(50),
    db.select({ s: t.supportRequests, assignee: t.users.name }).from(t.supportRequests).leftJoin(t.users, eq(t.users.id, t.supportRequests.assigneeId)).where(eq(t.supportRequests.teamId, teamId)).orderBy(desc(t.supportRequests.createdAt)),
    db.select({ name: t.users.name, values: t.creativeInputs.values }).from(t.teamMembers).innerJoin(t.creativeInputs, and(eq(t.creativeInputs.userId, t.teamMembers.userId), eq(t.creativeInputs.eventId, t.teamMembers.eventId))).innerJoin(t.users, eq(t.users.id, t.teamMembers.userId)).where(and(eq(t.teamMembers.teamId, teamId), isNull(t.teamMembers.leftAt))),
    gameOf(teamId),
  ]);
  return { team, members, tasks, devlogs, support, inputs, game };
}
export async function gameOf(teamId: string) {
  const [game] = await db.select().from(t.games).where(eq(t.games.teamId, teamId));
  if (!game) return null;
  const [versions, shots] = await Promise.all([
    db.select({ v: t.gameVersions, by: t.users.name, size: t.files.size }).from(t.gameVersions).leftJoin(t.users, eq(t.users.id, t.gameVersions.submittedBy)).leftJoin(t.files, eq(t.files.id, t.gameVersions.fileId)).where(eq(t.gameVersions.gameId, game.id)).orderBy(desc(t.gameVersions.number)),
    db.select().from(t.gameScreenshots).where(eq(t.gameScreenshots.gameId, game.id)),
  ]);
  return { ...game, versions, shots: shots.map((s) => s.fileId) };
}

export async function manageTeams(eventId: string) {
  const [teams, members, people, runs, changes] = await Promise.all([
    db.select({ team: t.teams, workspace: t.workspaces.name, game: t.games.title, gameId: t.games.id, gameStatus: t.games.status, finalVersionId: t.games.finalVersionId,
      versions: sql<number>`(select count(*)::int from game_versions v where v.game_id = ${ref(t.games.id)})`, lastVersionAt: sql<string | null>`(select max(submitted_at) from game_versions v where v.game_id = ${ref(t.games.id)})`,
      devlogs: sql<number>`(select count(*)::int from devlogs d where d.team_id = ${ref(t.teams.id)})`, tasksDone: sql<number>`(select count(*)::int from team_tasks k where k.team_id = ${ref(t.teams.id)} and k.status = 'done')`, tasks: sql<number>`(select count(*)::int from team_tasks k where k.team_id = ${ref(t.teams.id)})`,
      openSupport: sql<number>`(select count(*)::int from support_requests s where s.team_id = ${ref(t.teams.id)} and s.status <> 'resolved')`,
    }).from(t.teams).leftJoin(t.workspaces, eq(t.workspaces.id, t.teams.workspaceId)).leftJoin(t.games, eq(t.games.teamId, t.teams.id)).where(eq(t.teams.eventId, eventId)).orderBy(asc(t.teams.name)),
    activeMembers(eventId),
    db.select({ userId: t.users.id, name: t.users.name, category: t.eventMembers.category, hasInputs: sql<boolean>`exists (select 1 from creative_inputs c where c.event_id = ${ref(t.eventMembers.eventId)} and c.user_id = ${ref(t.users.id)})` }).from(t.eventMembers).innerJoin(t.users, eq(t.users.id, t.eventMembers.userId))
      .where(and(eq(t.eventMembers.eventId, eventId), eq(t.eventMembers.role, "participant"), eq(t.eventMembers.isActive, true))).orderBy(asc(t.users.name)),
    db.select({ run: t.teamRuns, by: t.users.name }).from(t.teamRuns).leftJoin(t.users, eq(t.users.id, t.teamRuns.byId)).where(eq(t.teamRuns.eventId, eventId)).orderBy(desc(t.teamRuns.at)).limit(10),
    db.select({ c: t.teamChanges, name: t.users.name, by: sql<string | null>`(select name from users b where b.id = ${ref(t.teamChanges.byId)})` }).from(t.teamChanges).innerJoin(t.users, eq(t.users.id, t.teamChanges.userId)).where(eq(t.teamChanges.eventId, eventId)).orderBy(desc(t.teamChanges.at)).limit(30),
  ]);
  return { teams: teams.map((x) => ({ ...x, members: members.filter((m) => m.teamId === x.team.id) })), people: people.map((p) => ({ ...p, teamId: members.find((m) => m.userId === p.userId)?.teamId ?? null })), runs, changes };
}
export const inputsOf = async (eventId: string, userId: string) => (await db.select().from(t.creativeInputs).where(and(eq(t.creativeInputs.eventId, eventId), eq(t.creativeInputs.userId, userId))))[0] ?? null;
export const supportQueue = (eventId: string) => db.select({ s: t.supportRequests, team: t.teams.name, assignee: t.users.name }).from(t.supportRequests).innerJoin(t.teams, eq(t.teams.id, t.supportRequests.teamId)).leftJoin(t.users, eq(t.users.id, t.supportRequests.assigneeId)).where(eq(t.teams.eventId, eventId)).orderBy(asc(t.supportRequests.status), desc(t.supportRequests.createdAt));
export const deadlineHistory = (eventId: string) => db.select({ d: t.deadlineChanges, team: t.teams.name, by: t.users.name }).from(t.deadlineChanges).leftJoin(t.teams, eq(t.teams.id, t.deadlineChanges.teamId)).leftJoin(t.users, eq(t.users.id, t.deadlineChanges.byId)).where(eq(t.deadlineChanges.eventId, eventId)).orderBy(desc(t.deadlineChanges.at));
