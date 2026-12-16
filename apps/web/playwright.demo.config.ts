import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4180/demo/";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/demo.pw-demo.ts",
  forbidOnly: !!process.env.CI,
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: {
    command: "pnpm exec vite preview --mode demo",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
