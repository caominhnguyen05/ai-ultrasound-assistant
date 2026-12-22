import { existsSync } from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

const BACKEND = "http://127.0.0.1:8766";
const FRONTEND = "http://localhost:3101";

const venv = path.resolve(__dirname, "../backend/.venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const python = process.env.E2E_PYTHON ?? (existsSync(venv) ? venv : "python");

/** E2E against the real app with mock providers (docs/plans/S6-QA1-e2e.md). Local only. */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts", // not *.test/*.spec, which Vitest would pick up
  // One backend with one switchable extractor: the tests must not overlap.
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  use: {
    ...devices["Desktop Chrome"],
    channel: "chrome",
    baseURL: FRONTEND,
    permissions: ["microphone"],
    launchOptions: {
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `"${python}" -m tests.e2e.server`,
      cwd: "../backend",
      url: `${BACKEND}/api/health`,
      timeout: 120_000,
    },
    {
      // A dev server: AUTH_PROVIDER=disabled is refused in a production build (D89).
      command: "npx next dev -p 3101",
      url: `${FRONTEND}/sessions`,
      env: { AUTH_PROVIDER: "disabled", BACKEND_API_URL: BACKEND },
      timeout: 120_000,
    },
  ],
});
