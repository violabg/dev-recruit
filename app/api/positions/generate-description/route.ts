import { requireStaff } from "@/lib/actions/require-staff";
import { positionDescriptionSchema } from "@/lib/schemas/position";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/services/actor";
import { describeAIError } from "@/lib/services/ai/generate";
import { streamPositionDescription } from "@/lib/services/ai-service";
import { aiLogger } from "@/lib/services/logger";
import { UserError } from "@/lib/services/user-error";
import { NextRequest } from "next/server";
import { ZodError } from "zod";

const refuse = (status: number, error: string) => Response.json({ error }, { status });

/** Streams a position's description, for whoever may create or edit one. */
export async function POST(request: NextRequest) {
  try {
    await requireStaff();

    const body = await request.json();
    const validated = positionDescriptionSchema.parse(body);

    const stream = await streamPositionDescription({
      title: validated.title ?? "",
      experienceLevel: validated.experienceLevel ?? "",
      skills: validated.skills ?? [],
      softSkills: validated.softSkills,
      contractType: validated.contractType,
      currentDescription: validated.currentDescription,
    });

    return stream.toTextStreamResponse();
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return refuse(401, SESSION_EXPIRED_MESSAGE);
    }
    if (error instanceof UserError) return refuse(403, error.message);
    if (error instanceof ZodError) {
      return refuse(400, error.issues[0]?.message ?? "Dati non validi");
    }

    aiLogger.error("Stream position description failed", { error });
    return refuse(500, describeAIError(error));
  }
}
