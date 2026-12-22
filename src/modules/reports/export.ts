import { PDFDocument, rgb } from "pdf-lib";
import { ZipFile } from "yazl";
import { fmtDateTime } from "@/lib/format";
import { loadFonts, wrapText } from "../certificates/pdf";
import type { Table } from "./queries";

/** CSV/Excel formül enjeksiyonu: =, +, -, @ ile başlayan metinler tırnakla etkisizleştirilir. */
export const safeCell = (v: string | number | null) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv(table: Table) {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(safeCell(v));
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM + noktalı virgül: Türkçe Excel doğrudan açar.
  return "\uFEFF" + [table.columns, ...table.rows].map((r) => r.map(cell).join(";")).join("\r\n");
}

const xml = (v: string) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const columnName = (i: number): string => (i >= 26 ? columnName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** Yalnızca yazma gerektiği için OOXML doğrudan üretilir: kalın ve sabit başlık, süzgeç, sütun genişliği. */
export async function toXlsx(table: Table) {
  const NS = "http://schemas.openxmlformats.org", head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', last = columnName(table.columns.length - 1);
  const cell = (v: string | number | null, r: number, c: number, style = "") => v === null ? "" : typeof v === "number" ? `<c r="${columnName(c)}${r}"${style}><v>${v}</v></c>` : `<c r="${columnName(c)}${r}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(String(safeCell(v)).slice(0, 32767))}</t></is></c>`;
  const row = (cells: (string | number | null)[], r: number, style?: string) => `<row r="${r}">${cells.map((v, c) => cell(v, r, c, style)).join("")}</row>`;
  const width = (i: number) => Math.min(40, Math.max(table.columns[i]!.length, ...table.rows.slice(0, 200).map((r) => String(r[i] ?? "").length)) + 2);
  const sheet = `${head}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${table.columns.map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${width(i)}" customWidth="1"/>`).join("")}</cols><sheetData>${row(table.columns, 1, ' s="1"')}${table.rows.map((r, i) => row(r, i + 2)).join("")}</sheetData><autoFilter ref="A1:${last}${table.rows.length + 1}"/></worksheet>`;
  const parts: Record<string, string> = {
    "[Content_Types].xml": `${head}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `${head}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${head}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="${xml(table.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${head}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${head}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": sheet,
  };
  const zip = new ZipFile(), chunks: Buffer[] = [];
  for (const [name, body] of Object.entries(parts)) zip.addBuffer(Buffer.from(body), name);
  zip.end();
  for await (const chunk of zip.outputStream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

export async function toPdf(table: Table, subtitle: string) {
  const pdf = await PDFDocument.create();
  const { regular, bold } = await loadFonts(pdf);
  const W = 842, H = 595, M = 36, size = 7.5, ink = rgb(0.1, 0.12, 0.2);
  const weights = table.columns.map((c, i) => Math.min(28, Math.max(5, c.length * 0.8, ...table.rows.slice(0, 100).map((r) => String(r[i] ?? "").length))));
  const total = weights.reduce((a, b) => a + b, 0), widths = weights.map((w) => ((W - 2 * M) * w) / total);
  let page = pdf.addPage([W, H]), y = H - M - 14;
  page.drawText(table.title, { x: M, y, size: 16, font: bold, color: ink });
  page.drawText(`${subtitle} · ${fmtDateTime(new Date())}`, { x: M, y: y - 16, size: 9, font: regular, color: rgb(0.4, 0.43, 0.5) });
  y -= 40;
  const row = (cells: (string | number | null)[], head = false) => {
    const font = head ? bold : regular;
    const lines = cells.map((c, i) => wrapText(typeof c === "number" ? c.toLocaleString("tr-TR") : c ?? "–", font, size, widths[i]! - 6).slice(0, 4));
    const h = Math.max(...lines.map((l) => l.length)) * 10 + 5;
    if (y - h < M) { page = pdf.addPage([W, H]); y = H - M; row(table.columns, true); }
    let x = M;
    lines.forEach((l, i) => { l.forEach((s, k) => page.drawText(s, { x: x + 3, y: y - 9 - k * 10, size, font, color: ink })); x += widths[i]!; });
    y -= h;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: head ? 1 : 0.4, color: head ? ink : rgb(0.82, 0.84, 0.88) });
  };
  row(table.columns, true);
  table.rows.forEach((r) => row(r));
  return pdf.save();
}
