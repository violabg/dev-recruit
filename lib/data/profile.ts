import { requireUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import type { ActorType } from "@/lib/db-types";

/**
 * Authoritative account record of the current user loaded from `users`.
 * Not cached: it depends on the session and runs per request inside Suspense.
 */
export type ProfileUser = {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  actor: ActorType;
  jobTitle: string | null;
  department: string | null;
  image: string | null;
  createdAt: string;
  lastLoginAt: string | null;
};

export async function getProfile(): Promise<{
  user: ProfileUser | null;
  error?: string;
}> {
  try {
    const current = await requireUser();
    const row = await db.orm.public.User.where({ id: current.id })
      .select(
        "id",
        "name",
        "firstName",
        "lastName",
        "email",
        "actor",
        "jobTitle",
        "department",
        "image",
        "createdAt",
        "lastLoginAt",
      )
      .first();

    if (!row) {
      return { user: null, error: "Utente non trovato" };
    }

    return {
      user: {
        ...row,
        createdAt: row.createdAt.toISOString(),
        lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
      },
    };
  } catch (error) {
    return {
      user: null,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
