import ExcelJS from "exceljs";
import { PDFDocument, rgb } from "pdf-lib";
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

export async function toXlsx(table: Table) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(table.title.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = table.columns.map((header, i) => ({ header, width: Math.min(40, Math.max(header.length, ...table.rows.slice(0, 200).map((r) => String(r[i] ?? "").length)) + 2) }));
  sheet.getRow(1).font = { bold: true };
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: table.columns.length } };
  for (const r of table.rows) sheet.addRow(r.map(safeCell));
  return Buffer.from(await book.xlsx.writeBuffer());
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
