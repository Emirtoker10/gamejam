import { asc, eq } from "drizzle-orm";
import { db, t } from "@/db/client";

export async function resources(eventId: string) {
  const [equipment, allocations, workspaces, meals, tasks, teams] = await Promise.all([
    db.select().from(t.equipment).where(eq(t.equipment.eventId, eventId)).orderBy(asc(t.equipment.name)),
    db.select({ equipmentId: t.equipmentAllocations.equipmentId, team: t.teams.name, quantity: t.equipmentAllocations.quantity }).from(t.equipmentAllocations).innerJoin(t.teams, eq(t.teams.id, t.equipmentAllocations.teamId)).where(eq(t.teams.eventId, eventId)),
    db.select().from(t.workspaces).where(eq(t.workspaces.eventId, eventId)).orderBy(asc(t.workspaces.name)),
    db.select().from(t.meals).where(eq(t.meals.eventId, eventId)).orderBy(asc(t.meals.servedAt)),
    db.select({ task: t.orgTasks, assignee: t.users.name }).from(t.orgTasks).leftJoin(t.users, eq(t.users.id, t.orgTasks.assigneeId)).where(eq(t.orgTasks.eventId, eventId)).orderBy(asc(t.orgTasks.status), asc(t.orgTasks.dueAt)),
    db.select().from(t.teams).where(eq(t.teams.eventId, eventId)).orderBy(asc(t.teams.name)),
  ]);
  return { equipment, allocations, workspaces, meals, tasks, teams };
}
