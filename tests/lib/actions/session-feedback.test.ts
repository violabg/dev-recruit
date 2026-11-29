import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  saveFeedbackDraft: vi.fn(),
  submitFeedback: vi.fn(),
  transcribeAudio: vi.fn(),
}));

vi.mock("@/lib/services/session-feedback", () => ({
  saveFeedbackDraft: services.saveFeedbackDraft,
  submitFeedback: services.submitFeedback,
}));
vi.mock("@/lib/services/ai/transcription", () => ({
  transcribeAudio: services.transcribeAudio,
}));

const cache = vi.hoisted(() => ({
  invalidateSessionFeedbackCache: vi.fn(),
  invalidateApplicationPhaseCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import {
  saveSessionFeedbackDraftAction,
  submitSessionFeedbackAction,
  transcribeDictationAction,
} from "@/lib/actions/session-feedback";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";
import { MAX_AUDIO_BYTES } from "@/lib/utils/audio";

const ref = {
  sessionId: "sess-1",
  applicationPhaseId: "ap-1",
  applicationId: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
  feedbackId: "fb-1",
};

const input = {
  sessionId: "sess-1",
  items: [{ id: "item-1", checked: true }],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
});

describe("saveSessionFeedbackDraftAction", () => {
  it("saves the draft and invalidates the feedback cache", async () => {
    services.saveFeedbackDraft.mockResolvedValue(ref);

    const result = await saveSessionFeedbackDraftAction(input);

    expect(result).toEqual({ success: true, feedbackId: "fb-1" });
    expect(cache.invalidateSessionFeedbackCache).toHaveBeenCalledWith({
      sessionId: "sess-1",
      applicationPhaseId: "ap-1",
      applicationId: "app-1",
    });
  });

  it("returns the Italian message of a refused draft", async () => {
    services.saveFeedbackDraft.mockRejectedValue(
      new UserError("I riscontri sono già stati inviati"),
    );
    const result = await saveSessionFeedbackDraftAction(input);
    expect(result).toEqual({
      success: false,
      error: "I riscontri sono già stati inviati",
    });
    expect(cache.invalidateSessionFeedbackCache).not.toHaveBeenCalled();
  });

  it("refuses invalid input before the service", async () => {
    const result = await saveSessionFeedbackDraftAction({
      sessionId: "sess-1",
      items: [],
      exerciseOutcome: "great",
    } as never);
    expect(result.success).toBe(false);
    expect(services.saveFeedbackDraft).not.toHaveBeenCalled();
  });
});

describe("submitSessionFeedbackAction", () => {
  it("submits and invalidates feedback, phase and candidate", async () => {
    services.submitFeedback.mockResolvedValue({
      ...ref,
      phaseStatus: "awaiting_decision",
    });

    const result = await submitSessionFeedbackAction(input);

    expect(result).toEqual({
      success: true,
      feedbackId: "fb-1",
      phaseStatus: "awaiting_decision",
    });
    expect(cache.invalidateSessionFeedbackCache).toHaveBeenCalled();
    expect(cache.invalidateApplicationPhaseCache).toHaveBeenCalledWith({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationPhaseId: "ap-1",
    });
    expect(cache.invalidateCandidateCache).toHaveBeenCalled();
  });

  it("returns the refusal of a non-interviewer", async () => {
    services.submitFeedback.mockRejectedValue(
      new UserError("Non partecipi a questa sessione"),
    );
    const result = await submitSessionFeedbackAction(input);
    expect(result).toEqual({
      success: false,
      error: "Non partecipi a questa sessione",
    });
  });
});

describe("transcribeDictationAction", () => {
  const formDataWith = (audio: Blob | null) => {
    const formData = new FormData();
    if (audio) formData.set("audio", audio);
    return formData;
  };

  it("refuses a missing audio file", async () => {
    const result = await transcribeDictationAction(formDataWith(null));
    expect(result).toEqual({
      success: false,
      error: "Nessun file audio fornito",
    });
  });

  it("refuses a recording that is too long", async () => {
    const audio = new File([new Uint8Array(MAX_AUDIO_BYTES + 1)], "audio.webm", {
      type: "audio/webm",
    });
    const result = await transcribeDictationAction(formDataWith(audio));
    expect(result).toEqual({
      success: false,
      error: "La registrazione è troppo lunga",
    });
  });

  it("returns the transcribed text", async () => {
    services.transcribeAudio.mockResolvedValue("Nota dettata");
    const audio = new File(["audio"], "audio.webm", { type: "audio/webm" });
    const result = await transcribeDictationAction(formDataWith(audio));
    expect(result).toEqual({ success: true, text: "Nota dettata" });
    expect(services.transcribeAudio).toHaveBeenCalledWith(expect.any(Uint8Array));
  });
});
