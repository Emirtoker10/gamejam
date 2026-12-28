import { randomBytes } from "node:crypto";
import { buffer } from "node:stream/consumers";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { readStored, sizeStored, streamStored, unlinkStored, writeStored, writeStream } from "@/lib/blob";
import { env } from "@/lib/env";

/** STORAGE_DRIVER hangisiyse onu sınar; CI bütün entegrasyon testlerini iki depoyla da koşar. */
const driver = env.STORAGE_DRIVER;
describe(`dosya deposu: ${driver}`, () => {
  it("parçalı içerik, aralık ve klasör silme aynı davranır", async () => {
    const data = randomBytes(1_300_000), root = `play/${driver}`;
    await db.transaction((tx) => writeStored(tx, `private/aa/${driver}`, data).then(async () => { expect((await readStored(`private/aa/${driver}`, tx)).equals(data)).toBe(true); }));
    expect(await sizeStored(`private/aa/${driver}`)).toBe(data.length);
    for (const [start, end] of [[0, 0], [524_287, 524_288], [100, 1_200_000], [1_299_999, 1_299_999]] as const) expect((await buffer(streamStored(`private/aa/${driver}`, { start, end }))).equals(data.subarray(start, end + 1))).toBe(true);
    expect((await buffer(streamStored(`private/aa/${driver}`))).equals(data)).toBe(true);
    await writeStream(`${root}/js/oyun.js`, Readable.from([Buffer.from("bir")])); await writeStream(`${root}/bos.txt`, Readable.from([])); await writeStream(`${root}2/kalan.txt`, Readable.from([Buffer.from("x")]));
    expect(await sizeStored(`${root}/bos.txt`)).toBe(0);
    await unlinkStored(root);
    expect(await sizeStored(`${root}/js/oyun.js`)).toBeNull(); expect(await sizeStored(`${root}2/kalan.txt`)).toBe(1);
    await expect(readStored("private/aa/olmayan")).rejects.toThrow();
  });

  it("geri alınan işlemin dosyası kalmaz", async () => {
    let undo: () => Promise<unknown> = async () => {};
    await expect(db.transaction(async (tx) => { undo = await writeStored(tx, `private/bb/${driver}`, Buffer.from("x")); throw new Error("geri al"); })).rejects.toThrow("geri al");
    await undo(); expect(await sizeStored(`private/bb/${driver}`)).toBeNull();
  });
});
