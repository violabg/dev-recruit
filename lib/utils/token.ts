import { db } from "@/lib/db";
import { randomUUID } from "node:crypto";

/**
 * Generates a unique exercise attempt token
 * Ensures uniqueness by checking against existing tokens in the database
 */
export const generateExerciseAttemptToken = async (): Promise<string> => {
  while (true) {
    const token = randomUUID().replace(/-/g, "");

    const existing = await db.orm.public.ExerciseAttempt.where({ token })
      .select("id")
      .first();

    if (!existing) {
      return token;
    }
  }
};
