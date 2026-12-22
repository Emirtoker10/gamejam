import { describe, expect, it } from "vitest";
import type { Command } from "@/lib/command";
import { execute } from "@/lib/command";
import { commands } from "@/modules/registry";
import { hours, user } from "./helpers";

/** Kayıttaki HER komut taranır; yeni eklenen bir uç da bu teste kendiliğinden girer. */
const id = "00000000-0000-4000-8000-000000000000";
describe("Yetki taraması", () => {
  const list = [...commands.values()];
  it(`${list.length} komutun tümü erişim kuralı bildirir`, () => {
    expect(list.length).toBeGreaterThan(80);
    for (const c of list) expect(c.access, c.name).toBeTruthy();
    expect(list.filter((c) => c.access === "public").map((c) => c.name).sort()).toEqual(["auth.consumeLink", "auth.login", "auth.requestLink", "auth.requestReset", "auth.setPassword"]);
  });
  it.each(list.filter((c) => c.access !== "public").map((c) => [c.name, c] as [string, Command]))("%s oturumsuz çağrılamaz", async (_n, c) => {
    await expect(execute(c, {}, { user: null })).rejects.toMatchObject({ status: 401 });
  });
  it("yönetici komutları sıradan kullanıcıya kapalıdır", async () => {
    const u = await user("Sıradan");
    const input = { email: "a@b.co", name: "Ad Soyad", isAdmin: "on", isActive: "on", userId: id, eventId: id, reason: "deneme", facultyId: id, departmentId: id, year: 2026, copyFromId: "", at: hours(1) };
    for (const c of list.filter((x) => x.access === "admin")) await expect(execute(c, input, { user: u }), c.name).rejects.toMatchObject({ status: 403 });
  });
});
