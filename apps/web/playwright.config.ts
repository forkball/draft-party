import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// End-to-end tests against the real API and Postgres. They start both servers,
// or reuse ones already running locally (`pnpm --filter server dev`, `pnpm --filter web dev`).
// The database comes from DATABASE_URL, or the repo's .env.

const API_URL = "http://localhost:8080";
const WEB_URL = "http://localhost:5173";
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: WEB_URL,
    // A phone-sized screen: the app is built mobile first.
    ...devices["Pixel 7"],
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "pnpm --filter server exec tsx --env-file-if-exists=../../.env src/index.ts",
      url: `${API_URL}/health`,
      reuseExistingServer: !CI,
      env: {
        PORT: "8080",
        ALLOWED_ORIGINS: WEB_URL,
        // Tokens only need to last the run, so CI needs no secret for this.
        GUEST_TOKEN_SECRET: process.env.GUEST_TOKEN_SECRET ?? randomBytes(32).toString("base64"),
        LOG_LEVEL: "warn",
        // Every browser the tests open is a new guest, more than the default 10 a minute.
        GUEST_RATE_LIMIT: "100",
        // Much shorter than the real 5 seconds: a whole draft waits for one break per
        // lot. The test that checks the break screen waits for it to appear.
        LOT_BREAK_MS: "500",
      },
    },
    {
      command: "pnpm --filter web exec vite dev --port 5173 --strictPort",
      url: WEB_URL,
      reuseExistingServer: !CI,
      env: { PUBLIC_API_URL: API_URL },
    },
  ],
});
