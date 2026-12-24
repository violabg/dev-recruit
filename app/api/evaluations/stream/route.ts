import { SESSION_EXPIRED_MESSAGE } from "@/lib/services/actor";
import { requireUser } from "@/lib/auth-server";
import {
  resumeEvaluationRequestSchema,
  resumeEvaluationResultSchema,
} from "@/lib/schemas";
import { streamTextWithFallback } from "@/lib/services/ai/generate";
import { aiLogger } from "@/lib/services/logger";
import {
  prepareResumeEvaluation,
  ResumeEvaluationError,
  saveResumeEvaluation,
} from "@/lib/services/resume-evaluation";

/**
 * Streams a resume-based evaluation to the browser and stores it once the
 * stream is complete. All evaluation rules live in
 * lib/services/resume-evaluation.
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (user.actor === "interviewer") {
      return Response.json({ error: "Accesso non disponibile" }, { status: 403 });
    }

    const body = resumeEvaluationRequestSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success) {
      return Response.json(
        { error: "candidateId e positionId sono obbligatori" },
        { status: 400 },
      );
    }

    const prepared = await prepareResumeEvaluation(
      body.data.candidateId,
      body.data.positionId,
    );

    const result = await streamTextWithFallback({
      task: "resume_evaluation",
      prompt: prepared.prompt,
      system: prepared.systemPrompt,
      schema: resumeEvaluationResultSchema,
      temperature: 0,
      seed: 42,
      // Reasoning plus the evaluation JSON: the provider default budget cuts
      // the answer short and the output would not validate after a full stream.
      maxOutputTokens: 8000,
    });

    // The browser reads the JSON text as it is written; the server stores
    // the validated output once the stream ends.
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of result.textStream) {
            controller.enqueue(encoder.encode(chunk));
          }

          // After streaming completes, validate and save BEFORE closing
          try {
            // Stores the CV triage summary; it never changes the stage
            await saveResumeEvaluation({
              candidateId: body.data.candidateId,
              positionId: body.data.positionId,
              title: prepared.title,
              promptVersion: prepared.promptVersion,
              result: await result.output,
              userId: user.id,
            });
            // No cache invalidation here: this runs after the Response was
            // returned, so revalidations would be lost. The client calls
            // syncResumeEvaluationAction once the stream ends.
          } catch (parseError) {
            aiLogger.error("Error validating/saving evaluation", {
              error: parseError,
            });
            // The evaluation was generated but not stored: fail the stream so
            // the client does not report a silent success.
            controller.error(
              new Error("Valutazione generata ma non salvata. Riprova."),
            );
            return;
          }

          // Close AFTER the database save is complete
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHENTICATED") {
      return Response.json(
        { error: SESSION_EXPIRED_MESSAGE },
        { status: 401 },
      );
    }

    if (error instanceof ResumeEvaluationError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    aiLogger.error("Error streaming evaluation", { error });
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Errore durante la generazione della valutazione",
      },
      { status: 500 }
    );
  }
}
