import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: vi.fn() } },
}));

import { proxy } from "@/proxy";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const getSession = vi.mocked(auth.api.getSession);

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
    getSession.mockResolvedValue(null as any);

    const response = await proxy(request("/dashboard"));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/auth/login");
    expect(location).toContain("callbackUrl=%2Fdashboard");
  });

  it("keeps the candidate pages public", async () => {
    getSession.mockResolvedValue(null as any);

    const response = await proxy(request("/recruiting/positions/x"));

    expect(isNext(response)).toBe(true);
  });

  it("sends a signed-in person from the root to the dashboard", async () => {
    getSession.mockResolvedValue({ user: { id: "u-1" } } as any);

    const response = await proxy(request("/"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("lets a signed-in person through", async () => {
    getSession.mockResolvedValue({ user: { id: "u-1" } } as any);

    const response = await proxy(request("/dashboard"));

    expect(isNext(response)).toBe(true);
  });
});

describe("proxy with the POC flag on", () => {
  beforeEach(() => {
    vi.stubEnv("POC_MODE", "true");
  });

  it("still requires the login for a work-area page", async () => {
    getSession.mockResolvedValue(null as any);

    const response = await proxy(request("/dashboard"));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/auth/login");
    expect(location).toContain("callbackUrl=%2Fdashboard");
  });

  it("still requires the login for an admin page", async () => {
    getSession.mockResolvedValue(null as any);

    const response = await proxy(request("/admin"));

    expect(response.status).toBe(307);
    const location = response.headers.get("location") ?? "";
    expect(location).toContain("/auth/login");
    expect(location).toContain("callbackUrl=%2Fadmin");
  });

  it("keeps the candidate pages public", async () => {
    getSession.mockResolvedValue(null as any);

    const response = await proxy(request("/recruiting/positions/x"));

    expect(isNext(response)).toBe(true);
  });

  it("sends a signed-in person from the root to the dashboard", async () => {
    getSession.mockResolvedValue({ user: { id: "u-1" } } as any);

    const response = await proxy(request("/"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/dashboard");
  });

  it("lets a signed-in person through", async () => {
    getSession.mockResolvedValue({ user: { id: "u-1" } } as any);

    const response = await proxy(request("/admin"));

    expect(isNext(response)).toBe(true);
  });
});
