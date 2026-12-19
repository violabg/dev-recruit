import { defineConfig } from "@playwright/test";
import { SESSION_FILE } from "./e2e/session";

const PORT = 3111;

/**
 * End-to-end tests on a local production build, with the configured database:
 * they only open pages. They need a saved session (`pnpm test:e2e:login`).
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  forbidOnly: true,
  reporter: "list",
  // Same host as the sign-in: the saved cookies belong to it
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    storageState: SESSION_FILE,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/auth/login`,
    env: { EXPOSE_TESTING_API: "1" },
    timeout: 5 * 60 * 1000,
    // A server without the testing API would not pause anything
    reuseExistingServer: false,
  },
});
