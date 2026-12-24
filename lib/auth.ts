import { prismaAdapter } from "@prisma/orm-better-auth";
import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { BANNED_USER_MESSAGE } from "@/lib/utils/auth-errors";
import { revalidateUserCache } from "@/lib/utils/cache-utils";
import { db } from "./db";
import prisma from "./prisma";
import { authLogger } from "./services/logger";
import {
  getDirectoryEmployeeByOid,
  GUID_REGEX,
  isMicrosoftDirectoryConfigured,
} from "./services/microsoft-directory";
import { recordLastLogin } from "./services/users";

/**
 * HTTP paths of the auth router that answer 404. User management runs only
 * through server actions (auth.api calls are not affected by this list), and
 * Microsoft Entra ID is the sole identity provider.
 */
export const USER_MANAGEMENT_DISABLED_PATHS: readonly string[] = [
  "/sign-up/email",
  "/sign-in/email",
  "/change-password",
  "/verify-password",
  "/update-user",
  "/change-email",
  "/delete-user",
  "/delete-user/callback",
  "/link-social",
  "/unlink-account",
  "/list-accounts",
  "/account-info",
  "/get-access-token",
  "/refresh-token",
  "/verify-email",
  "/request-password-reset",
  "/reset-password",
  "/send-verification-email",
  "/admin/create-user",
  "/admin/list-users",
  "/admin/get-user",
  "/admin/set-role",
  "/admin/update-user",
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/set-user-password",
  "/admin/list-user-sessions",
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
  "/admin/remove-user",
  "/admin/impersonate-user",
  "/admin/stop-impersonating",
  "/admin/has-permission",
];

type IdTokenClaims = {
  given_name?: string;
  family_name?: string;
  name?: string;
};

function decodeIdTokenClaims(idToken: string | null | undefined): IdTokenClaims {
  if (!idToken) return {};
  const parts = idToken.split(".");
  if (parts.length < 2) return {};
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    const parsed = JSON.parse(json) as Record<string, unknown>;
    return {
      given_name:
        typeof parsed.given_name === "string" ? parsed.given_name : undefined,
      family_name:
        typeof parsed.family_name === "string" ? parsed.family_name : undefined,
      name: typeof parsed.name === "string" ? parsed.name : undefined,
    };
  } catch {
    return {};
  }
}

async function syncUserFromEntra(account: {
  providerId: string;
  accountId: string;
  userId: string;
  idToken?: string | null;
}): Promise<void> {
  if (account.providerId !== "microsoft") return;

  const current = await prisma.user.findUnique({
    where: { id: account.userId },
    select: {
      name: true,
      firstName: true,
      lastName: true,
      jobTitle: true,
      department: true,
      email: true,
    },
  });
  if (!current) return;

  const claims = decodeIdTokenClaims(account.idToken);
  let employee = null;
  if (isMicrosoftDirectoryConfigured()) {
    try {
      employee = await getDirectoryEmployeeByOid(account.accountId);
    } catch (error) {
      authLogger.error("Failed to fetch Entra employee on sign-in", {
        accountId: account.accountId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const data: {
    name?: string;
    firstName?: string | null;
    lastName?: string | null;
    jobTitle?: string | null;
    department?: string | null;
    email?: string;
  } = {};

  if (employee) {
    if (employee.displayName !== current.name) {
      data.name = employee.displayName;
    }
    if ((employee.firstName ?? null) !== (current.firstName ?? null)) {
      data.firstName = employee.firstName ?? null;
    }
    if ((employee.lastName ?? null) !== (current.lastName ?? null)) {
      data.lastName = employee.lastName ?? null;
    }
    if ((employee.jobTitle ?? null) !== (current.jobTitle ?? null)) {
      data.jobTitle = employee.jobTitle ?? null;
    }
    if ((employee.department ?? null) !== (current.department ?? null)) {
      data.department = employee.department ?? null;
    }
    if (employee.email !== current.email) {
      const owner = await prisma.user.findUnique({
        where: { email: employee.email },
        select: { id: true },
      });
      if (!owner || owner.id === account.userId) {
        data.email = employee.email;
      }
    }
  } else {
    const name = claims.name?.trim();
    const firstName = claims.given_name?.trim();
    const lastName = claims.family_name?.trim();
    if (name && name !== current.name) data.name = name;
    if (firstName && firstName !== current.firstName) {
      data.firstName = firstName;
    }
    if (lastName && lastName !== current.lastName) {
      data.lastName = lastName;
    }
  }

  if (Object.keys(data).length === 0) {
    return;
  }

  try {
    await prisma.user.update({
      where: { id: account.userId },
      data,
    });
    revalidateUserCache();
  } catch (error) {
    authLogger.error("Failed to sync user from Entra ID", {
      userId: account.userId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export const auth = betterAuth({
  baseURL:
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000",
  database: prismaAdapter(db, { transaction: true }),
  disabledPaths: [...USER_MANAGEMENT_DISABLED_PATHS],
  emailAndPassword: {
    enabled: false,
  },
  onAPIError: {
    errorURL: "/auth/error",
  },
  account: {
    encryptOAuthTokens: true,
    // Identity binds strictly to the immutable Entra oid, never implicit email match.
    accountLinking: {
      enabled: false,
    },
  },
  socialProviders: {
    microsoft: {
      clientId: process.env.MICROSOFT_CLIENT_ID ?? "",
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET ?? "",
      tenantId: process.env.MICROSOFT_TENANT_ID ?? "",
      disableProfilePhoto: true,
      disableDefaultScope: true,
      scope: ["openid", "profile", "email"],
      mapProfileToUser: (profile) => {
        const email = (
          profile.email ??
          profile.preferred_username ??
          profile.upn ??
          ""
        )
          .trim()
          .toLowerCase();
        const name =
          profile.name?.trim() ||
          [profile.given_name, profile.family_name]
            .filter(Boolean)
            .join(" ")
            .trim() ||
          email;

        return {
          email,
          name,
          emailVerified: true,
        };
      },
    },
  },
  user: {
    additionalFields: {
      firstName: { type: "string", required: false, input: false },
      lastName: { type: "string", required: false, input: false },
      jobTitle: { type: "string", required: false, input: false },
      department: { type: "string", required: false, input: false },
      // The admin plugin declares these two optional, but their columns are
      // not nullable and the adapter refuses that difference.
      role: {
        type: "string",
        required: true,
        defaultValue: "user",
        input: false,
      },
      banned: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: false,
      },
    },
    validateUserInfo: async ({ source }) => {
      if (
        source.method !== "oauth" ||
        source.oauth?.providerId !== "microsoft"
      ) {
        return {
          error: "unauthorized_tenant_user",
          errorDescription: "Accesso riservato a Microsoft Entra ID",
        };
      }

      const profile = source.oauth.profile ?? {};
      const expectedTenant = process.env.MICROSOFT_TENANT_ID?.trim();
      if (
        !expectedTenant ||
        !GUID_REGEX.test(expectedTenant) ||
        typeof profile.tid !== "string" ||
        profile.tid.toLowerCase() !== expectedTenant.toLowerCase()
      ) {
        return {
          error: "unauthorized_tenant_user",
          errorDescription: "Accesso riservato al tenant Spindox",
        };
      }

      if (profile.acct === 1) {
        return {
          error: "guest_not_allowed",
          errorDescription: "Accesso riservato ai dipendenti Spindox",
        };
      }

      const oid =
        typeof profile.oid === "string" ? profile.oid.trim().toLowerCase() : "";
      if (!GUID_REGEX.test(oid)) {
        return {
          error: "unauthorized_tenant_user",
          errorDescription: "Identità Microsoft non valida",
        };
      }

      if (!isMicrosoftDirectoryConfigured()) {
        return {
          error: "directory_unavailable",
          errorDescription: "Directory aziendale non configurata",
        };
      }

      try {
        const employee = await getDirectoryEmployeeByOid(oid, {
          bypassCache: true,
        });
        if (!employee) {
          return {
            error: "guest_not_allowed",
            errorDescription: "Accesso riservato ai dipendenti Spindox abilitati",
          };
        }
      } catch (error) {
        authLogger.error("Failed to verify Entra employee during sign-in", {
          oid,
          error: error instanceof Error ? error.message : String(error),
        });
        return {
          error: "directory_unavailable",
          errorDescription: "Servizio Microsoft temporaneamente non disponibile",
        };
      }
    },
  },
  session: {
    // Session token expires in 7 days
    expiresIn: 7 * 24 * 60 * 60,
    // Refresh token if session is older than 1 day
    updateAge: 24 * 60 * 60,
    // Hard limit: sessions cannot be refreshed beyond 30 days
    absoluteTimeout: 30 * 24 * 60 * 60,
  },
  databaseHooks: {
    user: {
      create: {
        after: async () => {
          revalidateUserCache();
        },
      },
    },
    account: {
      create: {
        after: async (account) => {
          await syncUserFromEntra(account);
        },
      },
      update: {
        after: async (account) => {
          await syncUserFromEntra(account);
        },
      },
    },
    session: {
      create: {
        after: async (session) => {
          await recordLastLogin(prisma, session);
        },
      },
    },
  },
  plugins: [admin({ bannedUserMessage: BANNED_USER_MESSAGE })],
});
