import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetGraphTokenCacheForTests,
  getDirectoryEmployeeByEmail,
  getDirectoryEmployeeByOid,
  isMicrosoftDirectoryConfigured,
  searchDirectoryEmployees,
} from "@/lib/services/microsoft-directory";

const TENANT_ID = "6f9be7cc-7cff-4784-ae3e-f3f71ee8fd64";
const OID_A = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

function jsonResponse(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function tokenResponse(token = "tok-1", expiresIn = 3600) {
  return jsonResponse({ access_token: token, expires_in: expiresIn });
}

function graphUser(overrides: Record<string, unknown> = {}) {
  return {
    id: OID_A.toUpperCase(),
    displayName: "Mario Rossi",
    givenName: "Mario",
    surname: "Rossi",
    mail: "Mario.Rossi@Spindox.IT",
    userPrincipalName: "mario.rossi@spindox.it",
    jobTitle: "Engineer",
    department: "Tech",
    accountEnabled: true,
    userType: "Member",
    ...overrides,
  };
}

beforeEach(() => {
  __resetGraphTokenCacheForTests();
  vi.stubEnv("MICROSOFT_CLIENT_ID", "client-id");
  vi.stubEnv("MICROSOFT_CLIENT_SECRET", "client-secret");
  vi.stubEnv("MICROSOFT_TENANT_ID", TENANT_ID);
});

afterEach(() => {
  __resetGraphTokenCacheForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("isMicrosoftDirectoryConfigured", () => {
  it("requires client id, secret, and a concrete GUID tenant id", () => {
    expect(isMicrosoftDirectoryConfigured()).toBe(true);
    vi.stubEnv("MICROSOFT_TENANT_ID", "common");
    expect(isMicrosoftDirectoryConfigured()).toBe(false);
    vi.stubEnv("MICROSOFT_TENANT_ID", TENANT_ID);
    vi.stubEnv("MICROSOFT_CLIENT_SECRET", "");
    expect(isMicrosoftDirectoryConfigured()).toBe(false);
  });
});

describe("token cache, single-flight, 401 refresh, and 429 retry", () => {
  it("deduplicates concurrent token requests and caches the access token", async () => {
    let tokenCalls = 0;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) {
        tokenCalls++;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return tokenResponse("tok-shared", 3600);
      }
      return jsonResponse({ value: [graphUser()] });
    });
    vi.stubGlobal("fetch", fetchMock);

    await Promise.all([
      searchDirectoryEmployees("mario"),
      searchDirectoryEmployees("rossi"),
    ]);
    await searchDirectoryEmployees("bianchi");

    expect(tokenCalls).toBe(1);
  });

  it("clears cached token and retries once on HTTP 401", async () => {
    let tokenCalls = 0;
    let graphCalls = 0;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) {
        tokenCalls++;
        return tokenResponse(`tok-${tokenCalls}`, 3600);
      }
      graphCalls++;
      if (graphCalls === 1) {
        return new Response("unauthorized", { status: 401 });
      }
      return jsonResponse(graphUser());
    });
    vi.stubGlobal("fetch", fetchMock);

    const employee = await getDirectoryEmployeeByOid(OID_A);

    expect(employee?.oid).toBe(OID_A);
    expect(tokenCalls).toBe(2);
    expect(graphCalls).toBe(2);
  });

  it("retries once on HTTP 429 honoring Retry-After", async () => {
    let graphCalls = 0;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) {
        return tokenResponse();
      }
      graphCalls++;
      if (graphCalls === 1) {
        return new Response("rate limited", {
          status: 429,
          headers: { "retry-after": "0" },
        });
      }
      return jsonResponse(graphUser());
    });
    vi.stubGlobal("fetch", fetchMock);

    const employee = await getDirectoryEmployeeByOid(OID_A);

    expect(employee?.oid).toBe(OID_A);
    expect(graphCalls).toBe(2);
  });
});

describe("searchDirectoryEmployees", () => {
  it("sanitizes search queries and omits mail ne null from $filter", async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) return tokenResponse();
      requestedUrls.push(url);
      return jsonResponse({
        value: [
          graphUser({
            id: "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e",
            displayName: "Zoe NoName",
            givenName: null,
            surname: null,
            mail: null,
            userPrincipalName: "zoe@spindox.it",
          }),
          graphUser(),
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await searchDirectoryEmployees('Mario" OR "x');

    expect(results).toHaveLength(2);
    // Complete first/last name sorts ahead of missing given/surname
    expect(results[0]?.displayName).toBe("Mario Rossi");
    expect(results[1]?.email).toBe("zoe@spindox.it");

    const parsed = new URL(requestedUrls[0]!);
    expect(parsed.searchParams.get("$filter")).toBe(
      "accountEnabled eq true and userType eq 'Member'",
    );
    expect(parsed.searchParams.get("$search")).toBe(
      '"displayName:Mario OR x" OR "mail:Mario OR x"',
    );
    expect(parsed.searchParams.get("$count")).toBe("true");
  });

  it("returns empty array for short or sanitized-empty queries without calling Graph", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await searchDirectoryEmployees("a")).toEqual([]);
    expect(await searchDirectoryEmployees('"""')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("getDirectoryEmployeeByOid cache and bypassCache", () => {
  it("caches positive results for 60s unless bypassCache is true", async () => {
    let graphCalls = 0;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) return tokenResponse();
      graphCalls++;
      return jsonResponse(graphUser());
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = await getDirectoryEmployeeByOid(OID_A);
    const cached = await getDirectoryEmployeeByOid(OID_A);
    const bypassed = await getDirectoryEmployeeByOid(OID_A, {
      bypassCache: true,
    });

    expect(first?.oid).toBe(OID_A);
    expect(cached).toEqual(first);
    expect(bypassed).toEqual(first);
    expect(graphCalls).toBe(2);
  });

  it("evicts cached entry when bypassed lookup returns 404 or disabled user", async () => {
    let graphCalls = 0;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) return tokenResponse();
      graphCalls++;
      if (graphCalls === 1) return jsonResponse(graphUser());
      return jsonResponse(graphUser({ accountEnabled: false }));
    });
    vi.stubGlobal("fetch", fetchMock);

    expect(await getDirectoryEmployeeByOid(OID_A)).not.toBeNull();
    expect(
      await getDirectoryEmployeeByOid(OID_A, { bypassCache: true }),
    ).toBeNull();
    expect(graphCalls).toBe(2);
  });
});

describe("getDirectoryEmployeeByEmail", () => {
  it("falls back to userPrincipalName when mail yields no match", async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/oauth2/v2.0/token")) return tokenResponse();
      requestedUrls.push(url);
      if (requestedUrls.length === 1) {
        return jsonResponse({ value: [] });
      }
      return jsonResponse({ value: [graphUser()] });
    });
    vi.stubGlobal("fetch", fetchMock);

    const found = await getDirectoryEmployeeByEmail("Mario.UPN@Spindox.it");

    expect(found?.oid).toBe(OID_A);
    expect(new URL(requestedUrls[0]!).searchParams.get("$filter")).toContain(
      "mail eq 'mario.upn@spindox.it'",
    );
    expect(new URL(requestedUrls[1]!).searchParams.get("$filter")).toContain(
      "userPrincipalName eq 'mario.upn@spindox.it'",
    );
  });
});
