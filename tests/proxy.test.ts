import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));

import { proxy } from "@/proxy";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const getSession = vi.mocked(auth.api.getSession);

/** What better-auth answers with `returnHeaders`; `cookies` are the renewed ones. */
function sessionOf(session: unknown, cookies: string[] = []) {
  const headers = new Headers();
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  getSession.mockResolvedValue({ response: session, headers } as any);
}

function request(path: string): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"));
}

function isNext(response: Response): boolean {
  return response.headers.get("x-middleware-next") === "1";
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("POC_MODE", "false");
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.POC_MODE;
});

describe("proxy with the POC flag off", () => {
  it("redirects a signed-out page visit to the login with its callback", async () => {
    sessionOf(null);

    const response = await proxy(request("/dashboard"));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/auth/login");
    expect(location).toContain("callbackUrl=%2Fdashboard");
  });

  it("keeps the candidate pages public", async () => {
    sessionOf(null);

    const response = await proxy(request("/recruiting/positions/x"));

    expect(isNext(response)).toBe(true);
  });

  it("keeps the video presentation and its files public", async () => {
    sessionOf(null);

    for (const path of ["/presentazione", "/presentazione/audio/colonna-sonora.m4a"]) {
      expect(isNext(await proxy(request(path)))).toBe(true);
    }
  });

  it("sends a signed-in person from the root to the dashboard", async () => {
    sessionOf({ user: { id: "u-1" } });

    const response = await proxy(request("/"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("lets a signed-in person through", async () => {
    sessionOf({ user: { id: "u-1" } });

    const response = await proxy(request("/dashboard"));

    expect(isNext(response)).toBe(true);
  });
});

describe("proxy and the session cookies", () => {
  const renewed = [
    "better-auth.session_token=t; Path=/; HttpOnly",
    "better-auth.session_data=d; Path=/; Max-Age=60",
  ];

  it("sends every renewed cookie with the page", async () => {
    sessionOf({ user: { id: "u-1" } }, renewed);

    const response = await proxy(request("/dashboard"));

    expect(isNext(response)).toBe(true);
    expect(response.headers.getSetCookie()).toEqual(renewed);
  });

  it("clears the cookies of an ended session with the redirect", async () => {
    const expired = ["better-auth.session_token=; Path=/; Max-Age=0"];
    sessionOf(null, expired);

    const response = await proxy(request("/dashboard"));

    expect(response.status).toBe(307);
    expect(response.headers.getSetCookie()).toEqual(expired);
  });

  it("never reads the session for a public page", async () => {
    await proxy(request("/guida"));

    expect(getSession).not.toHaveBeenCalled();
  });
});

describe("proxy with the POC flag on", () => {
  beforeEach(() => {
    vi.stubEnv("POC_MODE", "true");
  });

  it("still requires the login for a work-area page", async () => {
    sessionOf(null);

    const response = await proxy(request("/dashboard"));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/auth/login");
    expect(location).toContain("callbackUrl=%2Fdashboard");
  });

  it("still requires the login for an admin page", async () => {
    sessionOf(null);

    const response = await proxy(request("/admin"));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/auth/login");
    expect(location).toContain("callbackUrl=%2Fadmin");
  });

  it("keeps the candidate pages public", async () => {
    sessionOf(null);

    const response = await proxy(request("/recruiting/positions/x"));

    expect(isNext(response)).toBe(true);
  });

  it("keeps the video presentation and its files public", async () => {
    sessionOf(null);

    for (const path of ["/presentazione", "/presentazione/audio/colonna-sonora.m4a"]) {
      expect(isNext(await proxy(request(path)))).toBe(true);
    }
  });

  it("sends a signed-in person from the root to the dashboard", async () => {
    sessionOf({ user: { id: "u-1" } });

    const response = await proxy(request("/"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("lets a signed-in person through", async () => {
    sessionOf({ user: { id: "u-1" } });

    const response = await proxy(request("/admin"));

    expect(isNext(response)).toBe(true);
  });
});
