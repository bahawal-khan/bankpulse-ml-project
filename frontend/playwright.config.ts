import { defineConfig } from "@playwright/test";

const PORT = 3000;
const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://testproj.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key",
  NEXT_PUBLIC_API_URL: "http://localhost:8000",
};

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Set PW_CHROME_PATH to use an already-installed Chrome instead of `npx playwright install chromium`
    launchOptions: process.env.PW_CHROME_PATH ? { executablePath: process.env.PW_CHROME_PATH, args: ["--no-sandbox"] } : {},
    acceptDownloads: true,
    trace: "off",
  },
  webServer: [
    // 1) the real model API (reuses one that is already running on port 8000)
    {
      command: `${process.env.E2E_PYTHON || "python"} -m uvicorn main:app --port 8000`,
      cwd: "../backend",
      url: "http://localhost:8000/api/health",
      reuseExistingServer: true,
      timeout: 120_000,
      env: { RATE_CHAT_PER_MIN: "500", RATE_CHAT_PER_DAY: "5000" },   // the tests ask many questions from one address; real visitors stay at 12 per minute
    },
    // 2) the production build of this frontend
    {
      command: `npm run build && npm run start -- -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: true,
      timeout: 300_000,
      env,
    },
  ],
});
