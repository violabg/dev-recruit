import type { ActorType } from "@/lib/prisma/client";
import prisma from "@/lib/prisma";
import { cacheTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { UserError } from "@/lib/services/user-error";
import { auth } from "./auth";
import { isPocMode, POC_USER_COOKIE } from "./poc";
import {
  POC_USER_SELECT,
  resolvePocUser,
} from "./services/poc-identity";
import { authLogger } from "./services/logger";
import { CacheTags } from "./utils/cache-utils";

/**
 * The user an operation runs for: the better-auth session user, with the
 * actor of the person. Under the POC flag the header selector may change
 * which user the app acts as, never whether there is a session.
 */
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  actor: ActorType;
  role?: string | null;
  banned?: boolean | null;
  emailVerified: boolean;
  image?: string | null;
};

/**
 * The people behind a request: who signed in, and who the app acts as. They
 * differ only under the POC flag, when the header selector picked someone.
 */
export type Identity = {
  signedIn: CurrentUser;
  actingAs: CurrentUser;
};

/**
 * Resolves the identity of the request. The session is always required: the
 * cookie `dr-poc-user` only picks who the app acts as, and a missing or banned
 * selection falls back to the signed-in user. The stored row is read every
 * time, so a ban, a deletion or a new actor never waits for the session cookie.
 *
 * It writes nothing: the proxy renews the session and its cookie.
 */
async function readIdentity(options: {
  disableCookieCache: boolean;
}): Promise<Identity | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { ...options, disableRefresh: true },
  });

  if (!session?.user) {
    authLogger.debug("Session not available or expired");
    return null;
  }

  const row = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      ...POC_USER_SELECT,
      accounts: {
        where: { providerId: "microsoft" },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!row) {
    authLogger.debug("Session user missing", {
      userId: session.user.id,
    });
    return null;
  }

  const { accounts, ...signedIn } = row;
  if (signedIn.banned || accounts.length === 0) {
    authLogger.debug("Session user banned or missing Microsoft binding", {
      userId: session.user.id,
    });
    return null;
  }

  if (!isPocMode() || signedIn.actor !== "admin") {
    return { signedIn, actingAs: signedIn };
  }

  const selectedId = (await cookies()).get(POC_USER_COOKIE)?.value;
  return {
    signedIn,
    actingAs: await resolvePocUser(prisma, selectedId, signedIn),
  };
}

/**
 * The real signed-in user, ignoring any POC selector override. Checked on the
 * database so a revoked session or actor change takes effect immediately.
 */
export async function getSignedInUser(): Promise<CurrentUser | null> {
  try {
    const identity = await readIdentity({ disableCookieCache: true });
    return identity?.signedIn ?? null;
  } catch (error) {
    if (error instanceof Error && !error.message.includes("prerendering")) {
      authLogger.error("Failed to get signed-in user", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return null;
  }
}

/**
 * The current user, for guards, server actions and route handlers. The
 * session is checked on the database, never on its cookie copy, so a revoked
 * session stops at once. Null when nobody is signed in or the check fails.
 *
 * Server components use `requireViewer()`.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    const identity = await readIdentity({ disableCookieCache: true });
    return identity?.actingAs ?? null;
  } catch (error) {
    // Log only if it's not a prerendering error
    if (error instanceof Error && !error.message.includes("prerendering")) {
      authLogger.error("Failed to get current user", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return null;
  }
}

/**
 * The identity used to render the app. One read per request however many
 * components ask for it, and the rendered result stays in the browser of that
 * person, so links can be prefetched with it. The session may come from its
 * signed cookie (`SESSION_COOKIE_CACHE_SECONDS`).
 *
 * It arranges views only: anything that writes calls `requireUser()`.
 */
export async function getIdentity(): Promise<Identity | null> {
  "use cache: private";
  cacheTag(CacheTags.USERS);

  return readIdentity({ disableCookieCache: false });
}

/**
 * The user a server component renders for. Without one the page is closed and
 * the person goes to the login. Call it inside `<Suspense>`, before reading
 * any data, and never inside a "use cache" scope. Code that then reads the
 * clock or live data first does `await io()`.
 */
export async function requireViewer(): Promise<CurrentUser> {
  const identity = await getIdentity();
  if (!identity) redirect("/auth/login");
  return identity.actingAs;
}

/**
 * Require user to be authenticated
 * Throws an error if user is not authenticated
 * Use this in protected server actions
 *
 * When this throws, the error should be handled by the caller
 * to provide appropriate UI feedback (e.g., redirect to login)
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();

  if (!user) {
    // Throw with code that can be caught and handled specifically
    const error = new Error("UNAUTHENTICATED");
    (error as any).code = "UNAUTHENTICATED";
    throw error;
  }

  return user;
}

/**
 * Whether the user is an Amministratore. The only actor check in the app:
 * it guards the admin area and nothing else.
 */
export function isAdmin(
  user: { actor?: ActorType | null } | null | undefined
): boolean {
  return user?.actor === "admin";
}

/**
 * Require the real signed-in user (ignoring POC selector) to be an
 * administrator. Protects POC controls and directory provisioning.
 */
export async function requireSignedInAdmin(): Promise<CurrentUser> {
  const user = await getSignedInUser();

  if (!user) {
    const error = new Error("UNAUTHENTICATED");
    (error as any).code = "UNAUTHENTICATED";
    throw error;
  }

  if (!isAdmin(user)) {
    throw new UserError("Operazione riservata agli amministratori");
  }

  return user;
}

/**
 * Require an authenticated administrator. Use it in admin-area server
 * actions only, before parsing any input: the session is checked first
 * (Error("UNAUTHENTICATED") as requireUser), then the actor (UserError).
 */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();

  if (!isAdmin(user)) {
    throw new UserError("Operazione riservata agli amministratori");
  }

  return user;
}

/**
 * Require an administrator in an admin-area server component; anyone else
 * gets the not-found page. Call it after `await connection()`, never inside "use cache".
 */
export async function requireAdminPage(): Promise<CurrentUser> {
  const user = await getCurrentUser();

  if (!isAdmin(user)) {
    notFound();
  }

  return user!;
}
