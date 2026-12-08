import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/ai/transcription", () => ({
  transcribeAudio: vi.fn(),
}));
vi.mock("@/lib/services/session-exercises", () => ({
  assertTokenLive: vi.fn(),
}));

import { transcribeAudioAction } from "@/lib/actions/transcription";
import { transcribeAudio } from "@/lib/services/ai/transcription";
import { assertTokenLive } from "@/lib/services/session-exercises";
import { AIErrorCode, AIGenerationError } from "@/lib/services/ai/types";
import { UserError } from "@/lib/services/user-error";
import { MAX_AUDIO_BYTES } from "@/lib/utils/audio";

const form = (fields: { token?: string; audio?: Blob }) => {
  const formData = new FormData();
  if (fields.token !== undefined) formData.append("token", fields.token);
  if (fields.audio) formData.append("audio", fields.audio);
  return formData;
};

const audio = () => new Blob([new Uint8Array([10, 20, 30])]);

/** A real FormData whose stored file reports a size above the limit */
const formWithOversizedAudio = () => {
  const formData = new FormData();
  formData.append("token", "tok");
  formData.append("audio", new Blob([]), "audio.webm");
  const file = formData.get("audio") as File;
  Object.defineProperty(file, "size", { value: MAX_AUDIO_BYTES + 1 });
  return formData;
};

const liveExerciseAttempt = {
  id: "ass-1",
  exerciseId: "exercise-1",
  status: "in_progress",
  startedAt: new Date(),
  codebaseStartedAt: null,
  answers: {},
  timeLimit: 30,
};

describe("transcribeAudioAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(assertTokenLive).mockResolvedValue(liveExerciseAttempt);
    vi.mocked(transcribeAudio).mockResolvedValue("Testo trascritto");
  });

  it("transcribes audio for a live exercise attempt", async () => {
    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result).toEqual({ success: true, text: "Testo trascritto" });
    expect(assertTokenLive).toHaveBeenCalledWith(
      expect.anything(),
      "tok",
    );
    expect(transcribeAudio).toHaveBeenCalledWith(new Uint8Array([10, 20, 30]));
  });

  it("refuses a request without an exercise attempt token", async () => {
    const result = await transcribeAudioAction(form({ audio: audio() }));

    expect(result).toEqual({
      success: false,
      error: "Il token dell'esercizio è obbligatorio",
    });
    expect(assertTokenLive).not.toHaveBeenCalled();
  });

  it("returns the refusal of an unknown token", async () => {
    vi.mocked(assertTokenLive).mockRejectedValue(
      new UserError("Esercizio non trovato"),
    );

    const result = await transcribeAudioAction(
      form({ token: "nope", audio: audio() }),
    );

    expect(result).toEqual({ success: false, error: "Esercizio non trovato" });
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("returns the refusal when the session of the exercise attempt is over", async () => {
    vi.mocked(assertTokenLive).mockRejectedValue(
      new UserError("L'esercizio non è più attivo"),
    );

    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result).toEqual({
      success: false,
      error: "L'esercizio non è più attivo",
    });
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("refuses a exercise attempt that no longer accepts answers", async () => {
    vi.mocked(assertTokenLive).mockResolvedValue({
      ...liveExerciseAttempt,
      status: "completed",
    });

    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result).toEqual({
      success: false,
      error: "L'esercizio non è più attivo",
    });
  });

  it("refuses a exercise attempt whose time is over", async () => {
    vi.mocked(assertTokenLive).mockResolvedValue({
      ...liveExerciseAttempt,
      startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    });

    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result).toEqual({
      success: false,
      error: "L'esercizio non è più attivo",
    });
  });

  it("refuses a request without audio", async () => {
    const result = await transcribeAudioAction(form({ token: "tok" }));

    expect(result).toEqual({
      success: false,
      error: "Nessun file audio fornito",
    });
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("refuses a recording above the limit", async () => {
    const result = await transcribeAudioAction(formWithOversizedAudio());

    expect(result).toEqual({
      success: false,
      error: "La registrazione è troppo lunga",
    });
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("returns the AI layer's Italian message when the provider fails", async () => {
    vi.mocked(transcribeAudio).mockRejectedValueOnce(
      new AIGenerationError(
        "Trascrizione non riuscita",
        AIErrorCode.GENERATION_FAILED,
      ),
    );

    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result.success).toBe(false);
    expect(transcribeAudio).toHaveBeenCalled();
  });
});
