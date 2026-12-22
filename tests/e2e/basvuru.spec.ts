import { expect, test } from "@playwright/test";
import { api, as, open, PDF, sql } from "./yardimci";

test("aday başvurur, günceller; organizatör inceler ve kararı gerekçesiyle verir", async ({ browser }) => {
  const e = await open(), aday = await browser.newContext(as("aday")), p = await aday.newPage();
  await p.goto(`/basvuru/${e.slug}`);
  await p.getByRole("button", { name: "Başvuruyu gönder" }).click();
  await expect(p.locator('[aria-invalid="true"]').first()).toBeFocused(); // eksik alan: odak ilk hataya gider
  await p.getByLabel("Öğrenci numarası").fill("203999111"); await p.getByLabel("Telefon").fill("0555 111 22 33");
  await p.getByLabel("Fakülte ve bölüm").selectOption({ label: "Güzel Sanatlar Fakültesi / Resim" }); await p.getByLabel("Sınıf").selectOption({ index: 3 });
  await p.getByLabel("Genel not ortalaması").fill("3,42"); await p.getByLabel("Kategori").selectOption("designer");
  await p.getByLabel("Transkript").setInputFiles({ name: "sahte.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ zararlı") });
  await p.getByLabel(/aydınlatma metnindeki/).check(); await p.getByRole("button", { name: "Başvuruyu gönder" }).click();
  await expect(p.getByText(/Bu dosya türü kabul edilmiyor/).first()).toBeVisible(); // içerik imzası denetlenir
  await p.getByLabel("Transkript").setInputFiles(PDF); await p.getByRole("button", { name: "Başvuruyu gönder" }).click();
  await expect(p.getByText("Değerlendiriliyor")).toBeVisible();
  await p.getByLabel("Neden katılmak istiyorsun?").fill("<script>window.__xss=1</script>Çizimlerim oynansın."); await p.getByRole("button", { name: "Güncelle" }).click();
  await expect(p.getByText("Başvurunuz güncellendi.")).toBeVisible();

  const [row] = await sql("select id, transcript_file_id as file from applications where student_no = '203999111'");
  const org = await browser.newContext(as("organizator")), o = await org.newPage();
  await o.goto(`/yonetim/${e.slug}/basvurular?q=203999111`); await o.getByRole("link", { name: "Asya Korkmaz" }).click();
  await expect(o.getByText("Çizimlerim oynansın.")).toBeVisible(); expect(await o.evaluate(() => "__xss" in window)).toBe(false);
  expect((await org.request.get(`/api/files/${row!.file}`)).status()).toBe(200);
  for (const role of ["katilimci", "egitmen", "juri"] as const) { const c = await browser.newContext(as(role)); expect((await c.request.get(`/api/files/${row!.file}`)).status(), role).toBeGreaterThanOrEqual(403); await c.close(); }
  expect((await api(org.request, "applications.verifyStudent", { applicationId: row!.id, status: "verified" })).status()).toBe(200);
  expect((await api(org.request, "applications.decide", { applicationId: row!.id, status: "reserve", reason: "" })).status()).toBe(422); // gerekçe zorunlu
  expect((await api(org.request, "applications.decide", { applicationId: row!.id, status: "reserve", reason: "Portfolyo güçlü, kontenjan dolu." })).status()).toBe(200);
  await p.reload(); await expect(p.getByText(/Yedek listede/)).toBeVisible();
});
