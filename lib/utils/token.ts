import prisma from "@/lib/prisma";
import { randomUUID } from "node:crypto";

/**
 * Generates a unique exercise attempt token
 * Ensures uniqueness by checking against existing tokens in the database
 */
export const generateExerciseAttemptToken = async (): Promise<string> => {
  while (true) {
    const token = randomUUID().replace(/-/g, "");

    const existing = await prisma.exerciseAttempt.findUnique({
      where: { token },
      select: { id: true },
    });

    if (!existing) {
      return token;
    }
  }
};
