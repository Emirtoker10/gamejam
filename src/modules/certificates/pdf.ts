import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import type { t } from "@/db/client";
import { env } from "@/lib/env";
import { fmtDate } from "@/lib/format";
import { makeSprite } from "../teams/sprite";

const FONT_DIR = path.join(process.cwd(), "node_modules/dejavu-fonts-ttf/ttf");
export async function loadFonts(pdf: PDFDocument) {
  pdf.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all(["DejaVuSans.ttf", "DejaVuSerif-Bold.ttf"].map((f) => readFile(path.join(/* turbopackIgnore: true */ FONT_DIR, f))));
  return { regular: await pdf.embedFont(regular!, { subset: true }), bold: await pdf.embedFont(bold!, { subset: true }) };
}
const color = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);

export function wrapText(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

function sprite(page: PDFPage, seed: string, colors: string[], ground: string, x: number, y: number, cell: number) {
  const m = makeSprite(seed, colors, ground);
  m.cells.forEach((c, i) => { if (c) page.drawRectangle({ x: x + (i % m.size) * cell, y: y + (m.size - 1 - Math.floor(i / m.size)) * cell, width: cell + 0.2, height: cell + 0.2, color: color(m.palette[c]!) }); });
}

export async function certificatePdf(cert: typeof t.certificates.$inferSelect) {
  const s = cert.snapshot;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${s.title} – ${cert.number}`);
  const { regular, bold } = await loadFonts(pdf);
  const W = 842, H = 595, band = 190;
  const page = pdf.addPage([W, H]);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 0, y: 0, width: band, height: H, color: color(s.ground) });
  // Kişiye özgü karakter: belge numarasından türetilir, üç kez çizilir.
  for (let i = 0; i < 3; i++) sprite(page, `${cert.number}:${i % 2}`, [s.accent, s.thread], s.ground, 27, 30 + i * 182, 8);
  const x = band + 56, width = W - x - 56, ink = rgb(0.1, 0.12, 0.2), soft = rgb(0.35, 0.38, 0.45);
  page.drawText("BALIKESİR ÜNİVERSİTESİ", { x, y: H - 84, size: 11, font: regular, color: soft });
  page.drawText(s.title, { x, y: H - 128, size: 28, font: bold, color: ink });
  let y = H - 215;
  const nameSize = Math.min(34, (34 * width) / Math.max(width, bold.widthOfTextAtSize(s.name, 34)));
  page.drawText(s.name, { x, y, size: nameSize, font: bold, color: color(contrastOnWhite(s.accent) ? s.accent : s.ground) });
  y -= 44;
  for (const line of wrapText(s.body, regular, 13, width)) { page.drawText(line, { x, y, size: 13, font: regular, color: ink }); y -= 21; }
  if (s.signatory) page.drawText(s.signatory, { x, y: 92, size: 11, font: bold, color: ink });
  page.drawText(fmtDate(cert.issuedAt), { x, y: 74, size: 10, font: regular, color: soft });
  const qr = await pdf.embedPng(await QRCode.toBuffer(`${env.APP_URL}/belge/${cert.number}`, { margin: 0, width: 240 }));
  page.drawImage(qr, { x: W - 56 - 74, y: 74, width: 74, height: 74 });
  page.drawText(cert.number, { x: W - 56 - regular.widthOfTextAtSize(cert.number, 8), y: 58, size: 8, font: regular, color: soft });
  if (cert.revokedAt) page.drawText("İPTAL EDİLDİ", { x, y: 250, size: 54, font: bold, color: rgb(0.75, 0.1, 0.1), opacity: 0.35 });
  return pdf.save();
}
function contrastOnWhite(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! < 130;
}
