import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = { "@": path.resolve("src"), "server-only": path.resolve("tests/empty.ts") };
export default defineConfig({
  test: {
    reporters: ["default", ["junit", { outputFile: "test-results/vitest.xml" }]],
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], env: { APP_ENV: "test", APP_SECRET: "test-secret-test-secret-test-secret-000", DATABASE_URL: "postgres://x" } } },
      { resolve: { alias }, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], globalSetup: "tests/integration/global.ts", setupFiles: "tests/integration/setup.ts", testTimeout: 30_000, hookTimeout: 60_000, pool: "forks" } },
    ],
  },
});
