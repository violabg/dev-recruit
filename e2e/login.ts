/**
 * Saves a signed-in session for the end-to-end tests: opens Chrome on the
 * sign-in page of the running app and waits for a person to sign in. The
 * tests only read, so one session serves them all until it expires.
 *
 * The app must run on the address it signs in for (`pnpm dev`). Its cookies
 * belong to the host, not to the port, so they are valid for the test server.
 */
import { chmodSync } from "node:fs";
import { chromium } from "@playwright/test";
import { SESSION_FILE } from "./session";

const APP_URL = process.env.E2E_LOGIN_URL ?? "http://localhost:3000";
const TIME_TO_SIGN_IN = 15 * 60 * 1000;

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: false });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${APP_URL}/auth/login`);
    await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), {
      timeout: TIME_TO_SIGN_IN,
    });
    await context.storageState({ path: SESSION_FILE });
    chmodSync(SESSION_FILE, 0o600);
    console.log(`Session saved in ${SESSION_FILE}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
