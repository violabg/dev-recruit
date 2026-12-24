import { beforeEach, describe, expect, it, vi } from "vitest";
import { databaseOver } from "@/tests/mocks/memory-db";

// Who may write is the access oracle's (access.oracle.test.ts): here every guard lets the call through
vi.mock("@/lib/services/access", () => ({
  assertAdmin: vi.fn(),
  assertOrganizer: vi.fn(),
  assertPhasePreparer: vi.fn(),
  assertExerciseEditor: vi.fn(),
  assertSessionMember: vi.fn(),
  assertConductor: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

const prismaMock = vi.hoisted(() => ({
  applicationPhase: { findUnique: vi.fn() },
  phaseSession: { findUnique: vi.fn() },
  candidate: { findUnique: vi.fn() },
  positionPhase: { findUnique: vi.fn() },
  phasePreparation: { findUnique: vi.fn() },
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

const directory = vi.hoisted(() => ({
  resolveMicrosoftInterviewerRefs: vi.fn(),
}));
vi.mock("@/lib/services/microsoft-directory", () => ({
  isEntraRef: (value: string) => value.startsWith("entra:"),
  resolveMicrosoftInterviewerRefs: directory.resolveMicrosoftInterviewerRefs,
}));

const services = vi.hoisted(() => ({
  loadSession: vi.fn(),
  assertSessionStatus: vi.fn(),
  scheduleSession: vi.fn(),
  rescheduleSession: vi.fn(),
  cancelSession: vi.fn(),
  markSessionNoShow: vi.fn(),
  startSession: vi.fn(),
  completeSession: vi.fn(),
  saveSessionQuestions: vi.fn(),
  addLiveSessionQuestion: vi.fn(),
  openSessionExercise: vi.fn(),
  generateSessionQuestions: vi.fn(),
  extractResumeText: vi.fn(),
  resumePublicUrl: vi.fn((key: string) => `https://r2.example.com/${key}`),
}));

vi.mock("@/lib/services/sessions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/sessions")>()),
  loadSession: services.loadSession,
  assertSessionStatus: services.assertSessionStatus,
  scheduleSession: services.scheduleSession,
  rescheduleSession: services.rescheduleSession,
  cancelSession: services.cancelSession,
  markSessionNoShow: services.markSessionNoShow,
  startSession: services.startSession,
  completeSession: services.completeSession,
  saveSessionQuestions: services.saveSessionQuestions,
  addLiveSessionQuestion: services.addLiveSessionQuestion,
}));
vi.mock("@/lib/services/session-exercises", () => ({
  openSessionExercise: services.openSessionExercise,
}));
vi.mock("@/lib/services/ai/session-questions", () => ({
  generateSessionQuestions: services.generateSessionQuestions,
}));
vi.mock("@/lib/services/resume-evaluation", () => ({
  extractResumeText: services.extractResumeText,
}));
vi.mock("@/lib/services/r2-storage", () => ({
  resumePublicUrl: services.resumePublicUrl,
}));

const cache = vi.hoisted(() => ({
  invalidateSessionChange: vi.fn(),
  invalidateUserCache: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

import { redirect } from "next/navigation";
import { assertOrganizer } from "@/lib/services/access";
import {
  addLiveSessionQuestionAction,
  cancelSessionAction,
  completeSessionAction,
  generateSessionQuestionsAction,
  markSessionNoShowAction,
  openSessionExerciseAction,
  rescheduleSessionAction,
  saveSessionQuestionsAction,
  scheduleSessionAction,
  startSessionAction,
} from "@/lib/actions/sessions";
import { requireUser } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

const ref = {
  sessionId: "sess-1",
  applicationPhaseId: "ap-1",
  applicationId: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
};

const when = {
  scheduledAt: "2026-11-18T10:00:00+01:00",
  durationMinutes: 60,
  interviewerIds: ["user-1"],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
  services.loadSession.mockResolvedValue({
    ...ref,
    status: "scheduled",
    positionPhaseId: "phase-1",
    interviewerIds: ["user-1"],
  });
});

describe("scheduleSessionAction", () => {
  it("schedules, invalidates and opens the session page", async () => {
    services.scheduleSession.mockResolvedValue(ref);

    const result = await scheduleSessionAction({
      applicationPhaseId: "ap-1",
      ...when,
    });

    expect(result).toEqual({ success: true });
    expect(cache.invalidateSessionChange).toHaveBeenCalledWith(ref);
    expect(redirect).toHaveBeenCalledWith("/dashboard/sessions/sess-1");
  });

  it("returns the Italian message of a refused service", async () => {
    services.scheduleSession.mockRejectedValue(
      new UserError("La fase ha già una sessione attiva"),
    );
    const result = await scheduleSessionAction({
      applicationPhaseId: "ap-1",
      ...when,
    });
    expect(result).toEqual({
      success: false,
      error: "La fase ha già una sessione attiva",
    });
    expect(cache.invalidateSessionChange).not.toHaveBeenCalled();
  });

  it("refuses invalid input", async () => {
    const result = await scheduleSessionAction({
      applicationPhaseId: "ap-1",
      ...when,
      durationMinutes: 5,
    });
    expect(result).toEqual({ success: false, error: "Durata minima 10 minuti" });
    expect(services.scheduleSession).not.toHaveBeenCalled();
  });

  it("checks organizer and resolves entra refs before scheduling", async () => {
    const entraRef = "entra:a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
    prismaMock.applicationPhase.findUnique.mockResolvedValueOnce({
      application: { positionId: "pos-1" },
    });
    directory.resolveMicrosoftInterviewerRefs.mockResolvedValueOnce({
      ids: ["u-provisioned"],
      provisionedAny: true,
    });
    services.scheduleSession.mockResolvedValue(ref);

    const result = await scheduleSessionAction({
      applicationPhaseId: "ap-1",
      ...when,
      interviewerIds: [entraRef],
    });

    expect(result).toEqual({ success: true });
    expect(assertOrganizer).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      { userId: "user-1", role: "user" },
      "pos-1",
    );
    expect(directory.resolveMicrosoftInterviewerRefs).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      [entraRef],
    );
    expect(cache.invalidateUserCache).toHaveBeenCalled();
    expect(services.scheduleSession).toHaveBeenCalledWith(
      { userId: "user-1", role: "user" },
      expect.objectContaining({ interviewerIds: ["u-provisioned"] }),
    );
  });
});

describe("session lifecycle actions", () => {
  it("reschedules without redirecting", async () => {
    services.rescheduleSession.mockResolvedValue(ref);
    const result = await rescheduleSessionAction({ sessionId: "sess-1", ...when });
    expect(result).toEqual({ success: true });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("checks organizer and resolves entra refs before rescheduling", async () => {
    const entraRef = "entra:a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
    directory.resolveMicrosoftInterviewerRefs.mockResolvedValueOnce({
      ids: ["u-provisioned"],
      provisionedAny: true,
    });
    services.rescheduleSession.mockResolvedValue(ref);

    const result = await rescheduleSessionAction({
      sessionId: "sess-1",
      ...when,
      interviewerIds: [entraRef],
    });

    expect(result).toEqual({ success: true });
    expect(assertOrganizer).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      { userId: "user-1", role: "user" },
      "pos-1",
    );
    expect(cache.invalidateUserCache).toHaveBeenCalled();
    expect(services.rescheduleSession).toHaveBeenCalledWith(
      { userId: "user-1", role: "user" },
      expect.objectContaining({ interviewerIds: ["u-provisioned"] }),
    );
  });

  it("cancels and expires the session exercise attempt", async () => {
    services.cancelSession.mockResolvedValue(ref);
    const result = await cancelSessionAction({ sessionId: "sess-1" });
    expect(result).toEqual({ success: true });
    expect(cache.invalidateSessionChange).toHaveBeenCalledWith(ref, {
      exerciseAttemptId: null,
    });
  });

  it("marks the no show", async () => {
    services.markSessionNoShow.mockResolvedValue(ref);
    await expect(
      markSessionNoShowAction({ sessionId: "sess-1" }),
    ).resolves.toEqual({ success: true });
  });

  it("starts the session", async () => {
    services.startSession.mockResolvedValue(ref);
    await expect(startSessionAction({ sessionId: "sess-1" })).resolves.toEqual({
      success: true,
    });
  });

  it("completes the session and expires its exercise attempt", async () => {
    services.completeSession.mockResolvedValue({
      ...ref,
      exerciseAttemptId: "ass-1",
    });
    await completeSessionAction({ sessionId: "sess-1" });
    expect(cache.invalidateSessionChange).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: "sess-1" }),
      { exerciseAttemptId: "ass-1" },
    );
  });
});

describe("generateSessionQuestionsAction", () => {
  it("refuses a session that is not scheduled", async () => {
    services.assertSessionStatus.mockImplementation(() => {
      throw new UserError(
        "Le domande personalizzate si modificano solo prima della sessione",
      );
    });
    const result = await generateSessionQuestionsAction({ sessionId: "sess-1" });
    expect(result).toEqual({
      success: false,
      error: "Le domande personalizzate si modificano solo prima della sessione",
    });
  });

  it("refuses a candidate without a CV", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({ resumeUrl: null });
    const result = await generateSessionQuestionsAction({ sessionId: "sess-1" });
    expect(result).toEqual({ success: false, error: "Manca il CV: inserisci le domande a mano." });
  });

  it("refuses an unreadable CV", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      resumeUrl: "cand-1/cv.pdf",
    });
    services.extractResumeText.mockRejectedValue(new Error("pdf"));
    const result = await generateSessionQuestionsAction({ sessionId: "sess-1" });
    expect(result).toEqual({ success: false, error: "Il CV non è leggibile: inserisci le domande a mano" });
  });

  it("refuses a missing phase", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      resumeUrl: "cand-1/cv.pdf",
    });
    services.extractResumeText.mockResolvedValue("Esperienza nello sviluppo di API REST e test di integrazione con TypeScript");
    prismaMock.positionPhase.findUnique.mockResolvedValue(null);
    prismaMock.phasePreparation.findUnique.mockResolvedValue(null);
    const result = await generateSessionQuestionsAction({ sessionId: "sess-1" });
    expect(result).toEqual({ success: false, error: "Fase non trovata" });
  });

  it("returns the proposed questions", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      resumeUrl: "cand-1/cv.pdf",
    });
    services.extractResumeText.mockResolvedValue("Esperienza nello sviluppo di API REST e test di integrazione con TypeScript");
    prismaMock.positionPhase.findUnique.mockResolvedValue({
      name: "Tecnico",
      type: "technical",
      position: { title: "Backend", skills: ["SQL"], description: null },
    });
    prismaMock.phasePreparation.findUnique.mockResolvedValue({
      items: [{ text: "Verifica il CV" }],
    });
    services.generateSessionQuestions.mockResolvedValue({
      questions: [{ text: "Domanda", origin: "cv", sourceRef: "CV" }],
    });

    const result = await generateSessionQuestionsAction({
      sessionId: "sess-1",
      specificModel: "model-x",
    });

    expect(result).toEqual({
      success: true,
      questions: [{ text: "Domanda", origin: "cv", sourceRef: "CV" }],
    });
    expect(services.generateSessionQuestions).toHaveBeenCalledWith({
      resumeText: "Esperienza nello sviluppo di API REST e test di integrazione con TypeScript",
      phaseType: "technical",
      phaseName: "Tecnico",
      position: { title: "Backend", skills: ["SQL"], description: null },
      existingItems: ["Verifica il CV"],
      specificModel: "model-x",
    });
  });
});

describe("saveSessionQuestionsAction", () => {
  it("saves the questions and invalidates the session", async () => {
    services.saveSessionQuestions.mockResolvedValue(ref);
    const result = await saveSessionQuestionsAction({
      sessionId: "sess-1",
      questions: [{ text: "Domanda valida", origin: "manual" }],
    });
    expect(result).toEqual({ success: true });
    expect(cache.invalidateSessionChange).toHaveBeenCalled();
  });
});

describe("openSessionExerciseAction", () => {
  it("expires the session when the panel adds a question, so the page shows it", async () => {
    services.addLiveSessionQuestion.mockResolvedValue(ref);

    expect(
      await addLiveSessionQuestionAction({ sessionId: "sess-1", text: "Perché?" }),
    ).toEqual({ success: true });
    expect(cache.invalidateSessionChange).toHaveBeenCalledWith(ref);
  });

  it("returns the candidate link of the live exercise attempt", async () => {
    services.openSessionExercise.mockResolvedValue({
      ...ref,
      exerciseAttemptId: "ass-1",
      token: "token-1",
      created: true,
    });

    const result = await openSessionExerciseAction({ sessionId: "sess-1" });

    expect(result).toEqual({
      success: true,
      url: "http://localhost:3000/recruiting/token-1",
    });
    expect(cache.invalidateSessionChange).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: "sess-1", candidateId: "cand-1" }),
      { exerciseAttemptId: "ass-1" },
    );
  });
});
