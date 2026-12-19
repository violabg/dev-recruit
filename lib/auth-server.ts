import type { ActorType } from "@/lib/prisma/client";
import prisma from "@/lib/prisma";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { UserError } from "@/lib/services/user-error";
import { auth } from "./auth";
import { isPocMode, POC_USER_COOKIE } from "./poc";
import {
  POC_USER_SELECT,
  resolvePocUser,
  type PocUser,
} from "./services/poc-identity";
import { authLogger } from "./services/logger";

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
 * Get current user
 *
 * The session is always required: with the flag off it is the current user,
 * with the POC flag on it is the signed-in user unless the header selector
 * picked another one (cookie `dr-poc-user`). A missing or banned selection
 * falls back to the signed-in user, so the cookie can never take the session
 * away. Note: this requires headers() and cookies() to be available (not
 * during prerendering).
 *
 * Better Auth will automatically refresh the session token if it's stale
 * (see session.updateAge config in lib/auth.ts)
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    // Check if headers() is available (will throw during prerendering)
    const headersList = await headers();
    const response = await auth.api.getSession({
      headers: headersList,
    });

    if (!response || !response.user) {
      // Session is invalid or expired
      // Better Auth has already attempted refresh if possible
      authLogger.debug("Session not available or expired", {
        hasResponse: !!response,
        hasUser: !!response?.user,
      });
      return null;
    }

    const row = await prisma.user.findUnique({
      where: { id: response.user.id },
      select: { actor: true },
    });

    if (!row) {
      authLogger.debug("Session user not found", {
        userId: response.user.id,
      });
      return null;
    }

    if (!isPocMode()) {
      return { ...response.user, actor: row.actor };
    }

    const signedIn: PocUser | null = await prisma.user.findUnique({
      where: { id: response.user.id },
      select: POC_USER_SELECT,
    });

    if (!signedIn) {
      authLogger.debug("Signed-in user not found", {
        userId: response.user.id,
      });
      return null;
    }

    const store = await cookies();
    return await resolvePocUser(
      prisma,
      store.get(POC_USER_COOKIE)?.value,
      signedIn,
    );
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
 * Viewer id used only to arrange the view: which ownership button to offer,
 * whether a score is still hidden.
 *
 * The current actor is a request value: a server component that reads it must
 * first `await connection()` (`await searchParams` is not enough: reading the
 * session calls `new Date()`, which still fails while prerendering). It
 * is never read inside a "use cache" scope.
 *
 * Never use it to authorize: guards and server actions call getCurrentUser().
 */
export async function getViewerId(): Promise<string> {
  return (await getCurrentUser())?.id ?? "";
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
