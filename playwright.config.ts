import "./scripts/env";
import { defineConfig, devices } from "@playwright/test";

const port = 3100, baseURL = `http://localhost:${port}`;
/** Testler kendi veritabanında (ilmek_e2e), kendi dosya ve e-posta klasöründe, üretim derlemesine karşı koşar. */
export default defineConfig({
  testDir: "tests/e2e", outputDir: "test-results/e2e", fullyParallel: true, workers: process.env.CI ? 2 : 6, retries: process.env.CI ? 1 : 0, timeout: 30_000,
  reporter: [["list"], ["junit", { outputFile: "test-results/e2e.xml" }], ["html", { open: "never" }]],
  globalSetup: "./tests/e2e/setup.ts",
  use: { baseURL, locale: "tr-TR", timezoneId: "Europe/Istanbul", reducedMotion: "reduce", trace: "retain-on-failure", screenshot: "only-on-failure", ...(process.env.CI ? {} : { channel: process.env.PW_CHANNEL ?? "msedge" }) },
  projects: [{ name: "masaustu", use: { viewport: { width: 1280, height: 850 } }, testIgnore: /mobil|sezon/ }, { name: "mobil", use: { ...devices["Pixel 7"], ...(process.env.CI ? {} : { channel: process.env.PW_CHANNEL ?? "msedge" }) }, testMatch: /mobil/ },
    { name: "sezon", use: { actionTimeout: 6000, viewport: { width: 1280, height: 850 } }, testMatch: /sezon/, dependencies: ["masaustu", "mobil"] }],
  webServer: { command: "npx tsx scripts/e2e-server.ts", url: `${baseURL}/api/health`, timeout: 120_000, reuseExistingServer: false, stdout: "pipe" },
});
