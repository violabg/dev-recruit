/**
 * Saves a signed-in session for the end-to-end tests: opens Chrome on the
 * sign-in page of the running app and waits for a person to sign in. The
 * tests only read, so one session serves them all until it expires.
 *
 * Only cookies and origins belonging to APP_URL are persisted, so Microsoft
 * Entra ID SSO session cookies are never written to disk.
 */
import { chmodSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { SESSION_FILE } from "./session";

const APP_URL = process.env.E2E_LOGIN_URL ?? "http://localhost:3000";
const TIME_TO_SIGN_IN = 15 * 60 * 1000;

function matchesHost(domain: string, hostname: string): boolean {
  const normalizedDomain = domain.replace(/^\./, "").toLowerCase();
  const normalizedHost = hostname.toLowerCase();
  return (
    normalizedHost === normalizedDomain ||
    normalizedHost.endsWith(`.${normalizedDomain}`)
  );
}

async function main() {
  const appOrigin = new URL(APP_URL);
  const browser = await chromium.launch({ channel: "chrome", headless: false });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${APP_URL}/auth/login`);
    await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), {
      timeout: TIME_TO_SIGN_IN,
    });
    const rawState = await context.storageState();
    const filteredState = {
      cookies: rawState.cookies.filter((cookie) =>
        matchesHost(cookie.domain, appOrigin.hostname),
      ),
      origins: rawState.origins.filter(
        (origin) => origin.origin === appOrigin.origin,
      ),
    };
    writeFileSync(SESSION_FILE, JSON.stringify(filteredState, null, 2));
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
