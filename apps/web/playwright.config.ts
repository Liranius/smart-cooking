import { defineConfig } from "@playwright/test";

const previewPort = Number(process.env.SMART_COOKING_E2E_PORT ?? 4173);
if (!Number.isInteger(previewPort) || previewPort < 1 || previewPort > 65535) {
  throw new Error("Invalid SMART_COOKING_E2E_PORT");
}
const baseURL = `http://127.0.0.1:${previewPort}/smart-cooking/`;
const apiOrigin = "http://127.0.0.1:43198";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.pw.ts",
  forbidOnly: !!process.env.CI,
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: [
    {
      command: "node ../api/dist/main.js",
      url: `${apiOrigin}/health`,
      env: {
        NODE_ENV: "test",
        PORT: "43198",
        JWT_SECRET: "local-browser-test-session-secret",
        OWNER_USERNAME: "browser-test",
        // Test-only Argon2 hash for local-e2e-password.
        OWNER_PASSWORD_HASH:
          "$argon2id$v=19$m=65536,t=3,p=4$UIG8pmbSGZC6vEFOog4rrg$JT4/qeNbI0y3xjif5oZytxewA7dFA1s5lK+rN+Mb96A",
        DEEPSEEK_API_KEY: "unused-in-browser-tests",
        COOKIE_DOMAIN: "localhost",
        COOKIE_PATH: "/smart-cooking/api",
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `pnpm preview --host 127.0.0.1 --port ${previewPort} --strictPort`,
      env: { SMART_COOKING_API_ORIGIN: apiOrigin },
      url: baseURL,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
