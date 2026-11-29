import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/services/ai/transcription", () => ({
  transcribeAudio: vi.fn(),
}));
vi.mock("@/lib/services/session-tests", () => ({
  assertTokenLive: vi.fn(),
}));

import { transcribeAudioAction } from "@/lib/actions/transcription";
import { transcribeAudio } from "@/lib/services/ai/transcription";
import { assertTokenLive } from "@/lib/services/session-tests";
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

const liveAssessment = {
  id: "ass-1",
  quizId: "quiz-1",
  status: "in_progress",
  startedAt: new Date(),
  answers: {},
  timeLimit: 30,
};

describe("transcribeAudioAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(assertTokenLive).mockResolvedValue(liveAssessment);
    vi.mocked(transcribeAudio).mockResolvedValue("Testo trascritto");
  });

  it("transcribes audio for a live assessment", async () => {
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

  it("refuses a request without an assessment token", async () => {
    const result = await transcribeAudioAction(form({ audio: audio() }));

    expect(result).toEqual({
      success: false,
      error: "Il token del test è obbligatorio",
    });
    expect(assertTokenLive).not.toHaveBeenCalled();
  });

  it("returns the refusal of an unknown token", async () => {
    vi.mocked(assertTokenLive).mockRejectedValue(
      new UserError("Test non trovato"),
    );

    const result = await transcribeAudioAction(
      form({ token: "nope", audio: audio() }),
    );

    expect(result).toEqual({ success: false, error: "Test non trovato" });
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("returns the refusal when the session of the test is over", async () => {
    vi.mocked(assertTokenLive).mockRejectedValue(
      new UserError("Il test non è più attivo"),
    );

    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result).toEqual({
      success: false,
      error: "Il test non è più attivo",
    });
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it("refuses a test that no longer accepts answers", async () => {
    vi.mocked(assertTokenLive).mockResolvedValue({
      ...liveAssessment,
      status: "completed",
    });

    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result).toEqual({
      success: false,
      error: "Il test non è più attivo",
    });
  });

  it("refuses a test whose time is over", async () => {
    vi.mocked(assertTokenLive).mockResolvedValue({
      ...liveAssessment,
      startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    });

    const result = await transcribeAudioAction(
      form({ token: "tok", audio: audio() }),
    );

    expect(result).toEqual({
      success: false,
      error: "Il test non è più attivo",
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
