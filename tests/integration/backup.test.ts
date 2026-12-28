import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, t } from "@/db/client";
import { readStored } from "@/lib/blob";
import { backup, restore } from "../../scripts/backup-lib";
import { apply, event, hours, user } from "./helpers";

const secret = "yedek-anahtari-yalnizca-test";
let dir = "", base: { url: string; storage: string; secret: string };
beforeAll(async () => { dir = await mkdtemp(path.join(tmpdir(), "ilmek-yedek-")); base = { url: process.env.DATABASE_URL!, storage: process.env.STORAGE_DIR!, secret }; });
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("Yedekleme ve geri yükleme", () => {
  it("kayıtlar, dosyalar ve arşiv kilidi birebir geri gelir; yanlış anahtar ve bozuk dosya hiçbir şeyi değiştirmez", async () => {
    const admin = await user("Yönetici", { isAdmin: true }), e = await event(admin), { applicationId } = await apply(e.id);
    await db.update(t.events).set({ status: "archived", archivedAt: hours(0) }).where(eq(t.events.id, e.id));
    const [app] = await db.select().from(t.applications).where(eq(t.applications.id, applicationId)), [f] = await db.select().from(t.files).where(eq(t.files.id, app!.transcriptFileId!)), content = await readStored(f!.storageKey);
    const target = path.join(dir, "a.ilmek"), taken = await backup({ ...base, target });
    expect(taken.rows).toBeGreaterThan(10); if (process.env.STORAGE_DRIVER === "db") expect(taken.tables.file_blobs).toBe(1); else expect(taken.files).toBe(1);
    const raw = await readFile(target); expect(raw.includes(Buffer.from(app!.email))).toBe(false); // şifreli

    await user("Sonradan Eklenen");
    await expect(restore({ ...base, source: target, overwrite: false })).rejects.toThrow(/boş değil/);
    await expect(restore({ ...base, secret: "baska-bir-anahtar-123", source: target, overwrite: true })).rejects.toThrow(/anahtar yanlış/);
    const broken = Buffer.from(raw); broken[broken.length - 40]! ^= 1; await writeFile(path.join(dir, "b.ilmek"), broken);
    await expect(restore({ ...base, source: path.join(dir, "b.ilmek"), overwrite: true })).rejects.toThrow();
    expect(await db.$count(t.users)).toBe(taken.tables.users! + 1); // başarısız denemeler geri alındı

    const back = await restore({ ...base, source: target, overwrite: true });
    expect(back.tables).toEqual(Object.fromEntries(Object.entries(taken.tables).filter(([, n]) => n)));
    expect(await db.$count(t.users)).toBe(taken.tables.users);
    const [again] = await db.select().from(t.applications).where(eq(t.applications.id, applicationId)); expect(again).toEqual(app);
    expect((await readStored(f!.storageKey)).equals(content)).toBe(true);
    await expect(db.update(t.events).set({ name: "Değişti" }).where(eq(t.events.id, e.id))).rejects.toThrow(); // arşiv kilidi yine açık
    if (back.previousStorage) await rm(back.previousStorage, { recursive: true, force: true });
  });
});
