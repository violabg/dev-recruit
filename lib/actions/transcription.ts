"use server";

import { db } from "@/lib/db";
import { transcriptionRequestSchema } from "@/lib/schemas";
import { transcribeAudio } from "@/lib/services/ai/transcription";
import { assertTokenLive } from "@/lib/services/session-exercises";
import {
  acceptsAnswers,
  EXERCISE_INACTIVE_MESSAGE,
} from "@/lib/utils/exercise-attempt-utils";
import { MAX_AUDIO_BYTES } from "@/lib/utils/audio";
import type { ActionResult } from "@/lib/utils/action-result";
import { runAction, UserError } from "./run-action";

/**
 * Transcribe a spoken answer.
 *
 * Candidate-facing, so there is no signed-in user: the exercise attempt token is the
 * credential, and it only works while its session is live and the exercise attempt
 * still accepts answers.
 */
export async function transcribeAudioAction(
  formData: FormData,
): Promise<ActionResult<{ text: string }>> {
  return runAction("transcribeAudioAction", async () => {
    const audio = formData.get("audio");
    const { token } = transcriptionRequestSchema.parse({
      token: formData.get("token") ?? "",
    });

    const exerciseAttempt = await assertTokenLive(db, token);

    if (!audio || !(audio instanceof Blob)) {
      throw new UserError("Nessun file audio fornito");
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      throw new UserError("La registrazione è troppo lunga");
    }

    if (
      !acceptsAnswers({
        status: exerciseAttempt.status,
        startedAt: exerciseAttempt.startedAt,
        timeLimit: exerciseAttempt.timeLimit,
      })
    ) {
      throw new UserError(EXERCISE_INACTIVE_MESSAGE);
    }

    const text = await transcribeAudio(
      new Uint8Array(await audio.arrayBuffer()),
    );

    return { text };
  });
}
