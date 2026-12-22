import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { ZipFile } from "yazl";
import { db, t } from "@/db/client";
import { execute, type Command, type SessionUser } from "@/lib/command";
import { decrypt } from "@/lib/crypto";
import { commands } from "@/modules/registry";
import * as ev from "@/modules/events/commands";

export const hours = (h: number) => new Date(Date.now() + h * 3600_000);
export const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
export const file = (body: Buffer | string, name: string, type = "application/octet-stream") => new File([new Uint8Array(Buffer.from(body as Buffer))], name, { type });
export const pdf = () => file(PDF, "transkript.pdf", "application/pdf");

let n = 0;
export async function user(name = "Kişi", over: Partial<typeof t.users.$inferInsert> = {}): Promise<SessionUser> {
  const no = ++n; // await öncesinde alınır: eş zamanlı çağrılar aynı numarayı paylaşmasın
  const [u] = await db.insert(t.users).values({ name: `${name} ${no}`, email: `${name.toLowerCase().replace(/[^a-z]/g, "x")}${no}@ogr.balikesir.edu.tr`, emailVerifiedAt: new Date(), ...over }).returning();
  const [s] = await db.insert(t.sessions).values({ userId: u!.id, tokenHash: `h${no}`, expiresAt: hours(24) }).returning();
  return { id: u!.id, name: u!.name, email: u!.email, isAdmin: u!.isAdmin, sessionId: s!.id };
}
/** İşlemi, HTTP katmanının yaptığı gibi yetki/doğrulama/transaction hattından geçirir. */
export const call = (name: string, input: Record<string, unknown>, as: SessionUser | null): Promise<any> => execute(commands.get(name) as Command, input, { user: as });
export const status = (p: Promise<unknown>) => p.then(() => 200, (e: { status?: number }) => e.status ?? 500);

export async function event(admin: SessionUser, over: Partial<typeof t.events.$inferInsert> = {}, name = "Test Jam") {
  const { eventId } = await execute(ev.createEvent, { name, year: 2026, copyFromId: null }, { user: admin });
  const [e] = await db.update(t.events).set({ status: "published", applyOpensAt: hours(-48), applyClosesAt: hours(48), ...over }).where(eq(t.events.id, eventId)).returning();
  return e!;
}
let dep: Promise<string> | undefined;
export const department = () => (dep ??= (async () => {
  const [f] = await db.insert(t.faculties).values({ name: "Mühendislik Fakültesi" }).returning();
  const [d] = await db.insert(t.departments).values({ facultyId: f!.id, name: "Bilgisayar Mühendisliği" }).returning();
  return d!.id;
})());
export const studentNo = () => String(randomInt(100_000_000, 999_999_999));
export async function form(eventId: string, over: Record<string, unknown> = {}) {
  return { eventId, fullName: "Deneme Öğrenci", studentNo: studentNo(), phone: "0555 111 22 33", departmentId: await department(), grade: 3, gpa: "3,10", category: "programmer", transcript: pdf(), consent: "on", answers: "{}", ...over };
}
export async function apply(eventId: string, over: Record<string, unknown> = {}, verified = true) {
  const who = await user("Aday");
  const { applicationId } = await call("applications.submit", await form(eventId, over), who);
  if (verified) await db.update(t.applications).set({ studentStatus: "verified" }).where(eq(t.applications.id, applicationId));
  return { who, applicationId: applicationId as string };
}
export async function member(eventId: string, role: "organizer" | "instructor" | "assistant" | "jury" | "participant", category: "programmer" | "designer" = "programmer") {
  const who = await user(role);
  await db.insert(t.eventMembers).values({ eventId, userId: who.id, role, category: role === "participant" ? category : null });
  return who;
}
export async function team(eventId: string, members: SessionUser[], name = `Takım ${++n}`) {
  const no = ++n;
  const [row] = await db.insert(t.teams).values({ eventId, name, slug: `takim-${no}` }).returning();
  await db.insert(t.teamMembers).values(members.map((m) => ({ teamId: row!.id, eventId, userId: m.id, category: "programmer" as const })));
  return row!;
}
export async function lastLink(address: string, template: string) {
  const rows = await db.select().from(t.emails).where(eq(t.emails.toAddress, address)).orderBy(t.emails.createdAt);
  const mail = rows.filter((r) => r.template === template).at(-1);
  return { mail: mail!, token: mail?.secret ? decrypt(mail.secret).split("#")[1]! : "" };
}
export function zip(entries: Record<string, string | Buffer>) {
  return new Promise<Buffer>((ok, no) => {
    const z = new ZipFile(), parts: Buffer[] = [];
    for (const [k, v] of Object.entries(entries)) z.addBuffer(Buffer.from(v as string), k);
    z.outputStream.on("data", (d: Buffer) => parts.push(d)).on("end", () => ok(Buffer.concat(parts))).on("error", no);
    z.end();
  });
}
