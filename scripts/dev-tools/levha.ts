import { readdirSync } from "node:fs";
import sharp from "sharp";
/** Klasördeki ekran görüntülerini yan yana levhalara dizer: tsx levha.ts <klasör> <sütun> <genişlik> */
const [dir = ".", cols = "3", width = "640"] = process.argv.slice(2), n = +cols, w = +width;
const files = readdirSync(dir).filter((f) => /^\d.*\.png$/.test(f)).sort();
for (let s = 0; s * n < files.length; s++) {
  const imgs = await Promise.all(files.slice(s * n, s * n + n).map((f) => sharp(`${dir}/${f}`).resize({ width: w }).toBuffer({ resolveWithObject: true })));
  await sharp({ create: { width: n * (w + 12), height: Math.max(...imgs.map((i) => i.info.height)), channels: 3, background: "#888" } }).composite(imgs.map((i, k) => ({ input: i.data, left: k * (w + 12), top: 0 }))).png().toFile(`${dir}/levha-${s}.png`);
}
