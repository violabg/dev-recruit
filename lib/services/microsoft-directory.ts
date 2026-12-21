import type { PrismaClient } from "@/lib/prisma/client";
import {
  ensureDirectoryUser,
  resolveInterviewerRefs,
  type EmployeeLookup,
} from "@/lib/services/directory-provisioning";
import { authLogger } from "@/lib/services/logger";
import { UserError } from "@/lib/services/user-error";
import {
  ENTRA_ID_PREFIX,
  GUID_REGEX,
  isEntraRef,
  parseEntraRef,
  type DirectoryEmployee,
  type DirectorySearchResult,
} from "@/lib/utils/entra";
import { z } from "zod";

export {
  ENTRA_ID_PREFIX,
  GUID_REGEX,
  isEntraRef,
  parseEntraRef,
  type DirectoryEmployee,
  type DirectorySearchResult,
  type EmployeeLookup,
};

const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;
const EMPLOYEE_CACHE_TTL_MS = 60 * 1000;
const MAX_RETRY_AFTER_MS = 3000;
const GRAPH_USER_SELECT =
  "id,displayName,givenName,surname,mail,userPrincipalName,jobTitle,department,accountEnabled,userType";
const DIRECTORY_MIN_QUERY_LENGTH = 2;
const DIRECTORY_MAX_QUERY_LENGTH = 64;

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

type GraphUser = {
  id?: string;
  displayName?: string | null;
  givenName?: string | null;
  surname?: string | null;
  mail?: string | null;
  userPrincipalName?: string | null;
  jobTitle?: string | null;
  department?: string | null;
  accountEnabled?: boolean | null;
  userType?: string | null;
};

type CachedToken = {
  token: string;
  expiresAt: number;
};

let cachedToken: CachedToken | null = null;
let inflightTokenPromise: Promise<string> | null = null;
const employeeCache = new Map<
  string,
  { employee: DirectoryEmployee; expiresAt: number }
>();

export function __resetGraphTokenCacheForTests(): void {
  cachedToken = null;
  inflightTokenPromise = null;
  employeeCache.clear();
}

function getMicrosoftConfig(): {
  clientId: string;
  clientSecret: string;
  tenantId: string;
} | null {
  const clientId = process.env.MICROSOFT_CLIENT_ID?.trim();
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim();
  const tenantId = process.env.MICROSOFT_TENANT_ID?.trim();

  if (!clientId || !clientSecret || !tenantId || !GUID_REGEX.test(tenantId)) {
    return null;
  }

  return { clientId, clientSecret, tenantId };
}

export function isMicrosoftDirectoryConfigured(): boolean {
  return getMicrosoftConfig() !== null;
}

async function getGraphAccessToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt - TOKEN_REFRESH_MARGIN_MS > now) {
    return cachedToken.token;
  }

  if (inflightTokenPromise) {
    return inflightTokenPromise;
  }

  const config = getMicrosoftConfig();
  if (!config) {
    throw new UserError("Directory aziendale non configurata");
  }

  inflightTokenPromise = (async () => {
    const response = await fetch(
      `https://login.microsoftonline.com/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          scope: "https://graph.microsoft.com/.default",
          grant_type: "client_credentials",
        }),
      },
    );

    if (!response.ok) {
      authLogger.error("Microsoft Graph token request failed", {
        status: response.status,
      });
      throw new Error(`Microsoft Graph token request failed (${response.status})`);
    }

    const payload = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!payload.access_token) {
      throw new Error("Microsoft Graph token response missing access_token");
    }

    const expiresInSeconds =
      typeof payload.expires_in === "number" && payload.expires_in > 0
        ? payload.expires_in
        : 3600;
    cachedToken = {
      token: payload.access_token,
      expiresAt: Date.now() + expiresInSeconds * 1000,
    };
    return payload.access_token;
  })();

  try {
    return await inflightTokenPromise;
  } finally {
    inflightTokenPromise = null;
  }
}

function parseRetryAfterMs(headerValue: string | null): number {
  if (!headerValue) return 1000;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.max(seconds * 1000, 100), MAX_RETRY_AFTER_MS);
  }
  const dateMs = Date.parse(headerValue);
  if (Number.isFinite(dateMs)) {
    return Math.min(Math.max(dateMs - Date.now(), 100), MAX_RETRY_AFTER_MS);
  }
  return 1000;
}

async function graphFetch(url: string, attempt = 0): Promise<Response> {
  const token = await getGraphAccessToken();
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      ConsistencyLevel: "eventual",
    },
  });

  if (response.status === 401 && attempt === 0) {
    cachedToken = null;
    return graphFetch(url, attempt + 1);
  }

  if (response.status === 429 && attempt === 0) {
    const delayMs = parseRetryAfterMs(response.headers.get("retry-after"));
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return graphFetch(url, attempt + 1);
  }

  return response;
}

function normalizeGraphUser(raw: GraphUser): DirectoryEmployee | null {
  if (!raw.id || !GUID_REGEX.test(raw.id)) return null;
  if (raw.accountEnabled !== true || raw.userType !== "Member") return null;

  const email = (raw.mail ?? raw.userPrincipalName ?? "").trim().toLowerCase();
  if (!email) return null;

  const firstName = raw.givenName?.trim() || null;
  const lastName = raw.surname?.trim() || null;
  const displayName =
    raw.displayName?.trim() ||
    [firstName, lastName].filter(Boolean).join(" ").trim() ||
    email;

  return {
    oid: raw.id.toLowerCase(),
    displayName,
    firstName,
    lastName,
    email,
    jobTitle: raw.jobTitle?.trim() || null,
    department: raw.department?.trim() || null,
  };
}

function sanitizeSearchQuery(rawQuery: string): string {
  const trimmed = rawQuery.trim();
  if (trimmed.length < DIRECTORY_MIN_QUERY_LENGTH) return "";

  const bounded = trimmed.slice(0, DIRECTORY_MAX_QUERY_LENGTH);
  const cleaned = bounded
    .replace(/[^\p{L}\p{M}\p{N} .'@-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned.length >= DIRECTORY_MIN_QUERY_LENGTH ? cleaned : "";
}

export async function searchDirectoryEmployees(
  rawQuery: string,
  limit = 20,
): Promise<DirectoryEmployee[]> {
  const safe = sanitizeSearchQuery(rawQuery);
  if (!safe) return [];

  const top = String(Math.min(Math.max(Math.trunc(limit), 1), 25));
  const params = new URLSearchParams({
    $search: `"displayName:${safe}" OR "mail:${safe}"`,
    $filter: "accountEnabled eq true and userType eq 'Member'",
    $select: GRAPH_USER_SELECT,
    $top: top,
    $count: "true",
  });

  const response = await graphFetch(
    `https://graph.microsoft.com/v1.0/users?${params.toString()}`,
  );

  if (!response.ok) {
    authLogger.error("Microsoft Graph user search failed", {
      status: response.status,
    });
    throw new Error(`Microsoft Graph user search failed (${response.status})`);
  }

  const payload = (await response.json()) as { value?: GraphUser[] };
  const normalized = (payload.value ?? [])
    .map(normalizeGraphUser)
    .filter((entry): entry is DirectoryEmployee => entry !== null);

  return normalized.sort((a, b) => {
    const aComplete = a.firstName && a.lastName ? 0 : 1;
    const bComplete = b.firstName && b.lastName ? 0 : 1;
    if (aComplete !== bComplete) return aComplete - bComplete;
    return a.displayName.localeCompare(b.displayName, "it");
  });
}

export async function getDirectoryEmployeeByOid(
  oid: string,
  options?: { bypassCache?: boolean },
): Promise<DirectoryEmployee | null> {
  const normalizedOid = oid.trim().toLowerCase();
  if (!GUID_REGEX.test(normalizedOid)) return null;

  if (!options?.bypassCache) {
    const cached = employeeCache.get(normalizedOid);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.employee;
    }
  }

  const params = new URLSearchParams({ $select: GRAPH_USER_SELECT });
  const response = await graphFetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(normalizedOid)}?${params.toString()}`,
  );

  if (response.status === 404) {
    employeeCache.delete(normalizedOid);
    return null;
  }
  if (!response.ok) {
    authLogger.error("Microsoft Graph user lookup by oid failed", {
      status: response.status,
    });
    throw new Error(`Microsoft Graph user lookup failed (${response.status})`);
  }

  const payload = (await response.json()) as GraphUser;
  const normalized = normalizeGraphUser(payload);
  if (!normalized) {
    employeeCache.delete(normalizedOid);
    return null;
  }

  employeeCache.set(normalizedOid, {
    employee: normalized,
    expiresAt: Date.now() + EMPLOYEE_CACHE_TTL_MS,
  });
  return normalized;
}

async function findGraphUserByField(
  field: "mail" | "userPrincipalName",
  email: string,
): Promise<DirectoryEmployee | null> {
  const escaped = email.replaceAll("'", "''");
  const params = new URLSearchParams({
    $filter: `${field} eq '${escaped}' and accountEnabled eq true and userType eq 'Member'`,
    $select: GRAPH_USER_SELECT,
    $top: "2",
  });

  const response = await graphFetch(
    `https://graph.microsoft.com/v1.0/users?${params.toString()}`,
  );

  if (!response.ok) {
    authLogger.error("Microsoft Graph user lookup by email failed", {
      status: response.status,
      field,
    });
    throw new Error(`Microsoft Graph user lookup failed (${response.status})`);
  }

  const payload = (await response.json()) as { value?: GraphUser[] };
  const matches = (payload.value ?? [])
    .map(normalizeGraphUser)
    .filter((entry): entry is DirectoryEmployee => entry !== null);

  return matches.length === 1 ? matches[0] : null;
}

export async function getDirectoryEmployeeByEmail(
  email: string,
): Promise<DirectoryEmployee | null> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return null;

  const byMail = await findGraphUserByField("mail", parsed.data);
  if (byMail) return byMail;

  return findGraphUserByField("userPrincipalName", parsed.data);
}

export const ensureMicrosoftDirectoryUser = (db: PrismaClient, oid: string) =>
  ensureDirectoryUser(db, oid, getDirectoryEmployeeByOid);

export const resolveMicrosoftInterviewerRefs = (
  db: PrismaClient,
  refs: string[],
) => resolveInterviewerRefs(db, refs, getDirectoryEmployeeByOid);
