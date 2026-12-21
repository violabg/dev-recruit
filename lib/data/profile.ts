import { requireUser } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import type { ActorType } from "@/lib/prisma/client";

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
    const row = await prisma.user.findUnique({
      where: { id: current.id },
      select: {
        id: true,
        name: true,
        firstName: true,
        lastName: true,
        email: true,
        actor: true,
        jobTitle: true,
        department: true,
        image: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });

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
