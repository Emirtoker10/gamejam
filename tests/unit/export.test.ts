import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inflateRawSync } from "node:zlib";
import { toCsv, toXlsx } from "@/modules/reports/export";

const table = { title: "Başvurular / 2026: [taslak]", columns: ["Ad", "Puan"], rows: [["=HYPERLINK(\"http://x\")", 91.5], ["Ayşe <b> & \u0001Ünlü", null]] as (string | number | null)[][] };
/** Merkezi dizinden tek dosya okur; dış ZIP kitaplığına bağlı kalmadan içeriği doğrular. */
function entry(zip: Buffer, name: string) {
  for (let i = zip.indexOf("PK\x01\x02"); i >= 0; i = zip.indexOf("PK\x01\x02", i + 4)) {
    const len = zip.readUInt16LE(i + 28); if (zip.toString("utf8", i + 46, i + 46 + len) !== name) continue;
    const at = zip.readUInt32LE(i + 42), start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28), body = zip.subarray(start, start + zip.readUInt32LE(i + 20));
    return (zip.readUInt16LE(i + 10) ? inflateRawSync(body) : body).toString("utf8");
  } throw new Error(name);
}
describe("Dışa aktarma", () => {
  it("XLSX: formül enjeksiyonu ve özel karakterler etkisiz, sayılar sayı kalır", async () => {
    const zip = await toXlsx(table), sheet = entry(zip, "xl/worksheets/sheet1.xml");
    if (process.env.XLSX_OUT) writeFileSync(process.env.XLSX_OUT, zip);
    expect(sheet).toContain("'=HYPERLINK(&quot;http://x&quot;)"); expect(sheet).toContain("Ayşe &lt;b&gt; &amp; Ünlü"); expect(sheet).toContain('<c r="B2"><v>91.5</v></c>'); expect(sheet).not.toContain("<f>");
    expect(entry(zip, "xl/workbook.xml")).toMatch(/name="Başvurular {2,}2026/);
  });
  it("CSV: Türkçe Excel biçimi ve formül koruması", () => { const csv = toCsv(table); expect(csv.startsWith("\uFEFFAd;Puan")).toBe(true); expect(csv).toContain("91,5"); expect(csv).toContain("'=HYPERLINK"); });
});
