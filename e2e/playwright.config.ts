import { defineConfig } from "@playwright/test";

const SERVER_PORT = 5100;
const WEB_PORT = 5174;
export const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`;
export const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;

const CI = Boolean(process.env["CI"]);

export default defineConfig({
  testDir: "tests",
  // A full hand with real timers takes ~30 s.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // Tests share one server; each creates its own players and room, but keep them sequential
  // so timing-sensitive steps don't compete for the CPU.
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: WEB_URL,
    // Locally, drive the installed Chrome so no browser download is needed;
    // CI installs Playwright's Chromium.
    ...(CI ? {} : { channel: "chrome" }),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "pnpm exec tsx src/main.ts",
      cwd: "../apps/server",
      url: `${SERVER_URL}/healthz`,
      env: {
        PORT: String(SERVER_PORT),
        HOST: "127.0.0.1",
        ALLOWED_ORIGINS: WEB_URL,
        LOG_LEVEL: "warn",
        SESSIONS_PER_MINUTE: "1000",
      },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      // Test the production build, served by `vite preview`. This also avoids Vite refusing to
      // start a second dev server while `pnpm dev` is running. It builds into its own folder so
      // it never overwrites a normal build.
      command: `pnpm exec vite build --outDir dist-e2e && pnpm exec vite preview --outDir dist-e2e --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      cwd: "../apps/web",
      url: WEB_URL,
      env: { VITE_SERVER_URL: SERVER_URL },
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
  ],
});
