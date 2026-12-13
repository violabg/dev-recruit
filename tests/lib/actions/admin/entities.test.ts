import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

const prismaMock = vi.hoisted(() => ({
  positionPhase: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

const services = vi.hoisted(() => ({
  adminUpdatePosition: vi.fn(),
  adminDeletePosition: vi.fn(),
  adminUpdatePositionPhase: vi.fn(),
  adminDeletePositionPhase: vi.fn(),
  adminUpdateCandidate: vi.fn(),
  adminDeleteCandidate: vi.fn(),
  adminUpdateApplication: vi.fn(),
  adminDeleteApplication: vi.fn(),
  adminUpdateDecision: vi.fn(),
  adminUpdateExercise: vi.fn(),
  adminDeleteExercise: vi.fn(),
  adminDeleteQuestion: vi.fn(),
  adminUpdateApplicationPhase: vi.fn(),
  adminDeleteApplicationPhase: vi.fn(),
  adminUpdateSession: vi.fn(),
  adminDeleteSession: vi.fn(),
  adminUpdateFeedback: vi.fn(),
  adminDeleteFeedback: vi.fn(),
}));
vi.mock("@/lib/services/admin-corrections", () => services);

const cache = vi.hoisted(() => ({
  invalidatePositionCache: vi.fn(),
  invalidatePositionPhaseCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
  invalidateApplicationPhaseCache: vi.fn(),
  invalidateExerciseCache: vi.fn(),
  invalidateQuestionCache: vi.fn(),
  invalidateSessionCache: vi.fn(),
  invalidateSessionFeedbackCache: vi.fn(),
  invalidateApplicationProgress: vi.fn(),
  invalidateSessionChange: vi.fn(),
  invalidateFeedbackChange: vi.fn(),
}));
vi.mock("@/lib/utils/cache-utils", () => cache);

const storage = vi.hoisted(() => ({ deleteResumeFromR2: vi.fn() }));
vi.mock("@/lib/services/r2-storage", () => storage);
vi.mock("@/lib/services/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
  storageLogger: { error: vi.fn() },
}));

import { redirect } from "next/navigation";
import {
  adminDeleteApplicationAction,
  adminDeleteApplicationPhaseAction,
  adminDeleteCandidateAction,
  adminDeleteFeedbackAction,
  adminDeletePositionAction,
  adminDeletePositionPhaseAction,
  adminDeleteQuestionAction,
  adminDeleteExerciseAction,
  adminDeleteSessionAction,
  adminUpdateApplicationAction,
  adminUpdateApplicationPhaseAction,
  adminUpdateCandidateAction,
  adminUpdateDecisionAction,
  adminUpdateFeedbackAction,
  adminUpdatePositionAction,
  adminUpdatePositionPhaseAction,
  adminUpdateExerciseAction,
  adminUpdateSessionAction,
} from "@/lib/actions/admin/entities";
import { requireAdmin } from "@/lib/auth-server";
import { UserError } from "@/lib/services/user-error";

const ref = {
  applicationId: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
  applicationPhaseId: "ap-1",
  sessionId: "sess-1",
  feedbackId: "fb-1",
};

const reason = "Motivo di test";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireAdmin).mockResolvedValue({ id: "adm-1", role: "admin" } as never);
  prismaMock.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
    fn({}),
  );
  services.adminUpdatePositionPhase.mockResolvedValue({ positionId: "pos-1" });
  services.adminDeletePositionPhase.mockResolvedValue({ positionId: "pos-1" });
});

describe("admin area guard", () => {
  it("refuses a non-admin before any write", async () => {
    vi.mocked(requireAdmin).mockRejectedValue(
      new Error("UNAUTHENTICATED"),
    );
    const result = await adminUpdatePositionAction(
      "pos-1",
      {
        title: "Backend",
        description: null,
        ownerId: "user-1",
        status: "open",
        engagementType: "internal",
      },
      reason,
    );
    expect(result.success).toBe(false);
    expect(services.adminUpdatePosition).not.toHaveBeenCalled();
  });
});

describe("positions", () => {
  it("updates and invalidates", async () => {
    const result = await adminUpdatePositionAction(
      "pos-1",
      {
        title: "Backend",
        description: null,
        ownerId: "user-1",
        status: "open",
        engagementType: "internal",
      },
      reason,
    );
    expect(result).toEqual({ success: true });
    expect(cache.invalidatePositionCache).toHaveBeenCalledWith("pos-1");
  });

  it("deletes and redirects", async () => {
    await adminDeletePositionAction("pos-1", reason);
    expect(cache.invalidatePositionCache).toHaveBeenCalledWith("pos-1", {
      deleted: true,
    });
    expect(redirect).toHaveBeenCalledWith("/admin/positions");
  });

  it("updates a phase and invalidates its position", async () => {
    await adminUpdatePositionPhaseAction(
      "phase-1",
      {
        name: "Tecnico",
        type: "technical",
      },
      reason,
    );
    expect(cache.invalidatePositionPhaseCache).toHaveBeenCalledWith(
      "pos-1",
      "phase-1",
    );
  });

  it("refuses a phase that no longer exists", async () => {
    services.adminUpdatePositionPhase.mockRejectedValue(
      new UserError("Elemento non trovato"),
    );
    expect(
      await adminUpdatePositionPhaseAction(
        "phase-1",
        {
          name: "Tecnico",
          type: "technical",
        },
        reason,
      ),
    ).toEqual({ success: false, error: "Elemento non trovato" });
  });

  it("deletes a phase and redirects", async () => {
    await adminDeletePositionPhaseAction("phase-1", reason);
    expect(cache.invalidatePositionPhaseCache).toHaveBeenCalledWith(
      "pos-1",
      "phase-1",
      { deleted: true },
    );
    expect(redirect).toHaveBeenCalledWith("/admin/positions");
  });
});

describe("candidates", () => {
  it("updates and invalidates the candidate positions", async () => {
    services.adminUpdateCandidate.mockResolvedValue({ positionIds: ["pos-1"] });
    const result = await adminUpdateCandidateAction(
      "cand-1",
      {
        firstName: "Elena",
        lastName: "Ricci",
        email: "elena@example.com",
        doNotContact: false,
        doNotContactNote: null,
      },
      reason,
    );
    expect(result).toEqual({ success: true });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionIds: ["pos-1"],
    });
  });

  it("deletes the resume then redirects", async () => {
    services.adminDeleteCandidate.mockResolvedValue({
      positionIds: ["pos-1"],
      resumeUrl: "cand-1/cv.pdf",
    });
    await adminDeleteCandidateAction("cand-1", reason);
    expect(storage.deleteResumeFromR2).toHaveBeenCalledWith("cand-1/cv.pdf");
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionIds: ["pos-1"],
      deleted: true,
    });
    expect(redirect).toHaveBeenCalledWith("/admin/candidates");
  });

  it("keeps deleting when the storage delete fails", async () => {
    services.adminDeleteCandidate.mockResolvedValue({
      positionIds: [],
      resumeUrl: "cand-1/cv.pdf",
    });
    storage.deleteResumeFromR2.mockRejectedValue(new Error("r2"));
    await adminDeleteCandidateAction("cand-1", reason);
    expect(redirect).toHaveBeenCalledWith("/admin/candidates");
  });
});

describe("applications and decisions", () => {
  it("updates an application and invalidates phase and candidate", async () => {
    services.adminUpdateApplication.mockResolvedValue(ref);
    const result = await adminUpdateApplicationAction(
      "app-1",
      {
        stage: "triage",
        triageReasonId: null,
        triageNote: null,
        practicalInfo: null,
      },
      reason,
    );
    expect(result).toEqual({ success: true });
    expect(cache.invalidateApplicationProgress).toHaveBeenCalledWith({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
  });

  it("deletes an application and redirects", async () => {
    services.adminDeleteApplication.mockResolvedValue(ref);
    await adminDeleteApplicationAction("app-1", reason);
    expect(cache.invalidateApplicationProgress).toHaveBeenCalledWith(
      expect.objectContaining({ applicationId: "app-1", deleted: true }),
    );
    expect(redirect).toHaveBeenCalledWith("/admin/applications");
  });

  it("updates or clears the decision", async () => {
    services.adminUpdateDecision.mockResolvedValue(ref);
    const values = {
      decision: null,
      decisionReasonId: null,
      decisionNote: null,
      decisionSalary: null,
      decisionContractType: null,
      decisionDailyRate: null,
      decisionDurationMonths: null,
    };
    expect(await adminUpdateDecisionAction("app-1", values, reason)).toEqual({
      success: true,
    });
    expect(services.adminUpdateDecision).toHaveBeenCalledWith(
      expect.anything(),
      { actor: { userId: "adm-1", role: "admin" }, reason },
      "app-1",
      values,
    );
  });

  it("returns the service refusal", async () => {
    services.adminUpdateApplication.mockRejectedValue(
      new UserError("Elemento non trovato"),
    );
    expect(
      await adminUpdateApplicationAction(
        "app-1",
        {
          stage: "triage",
          triageReasonId: null,
          triageNote: null,
          practicalInfo: null,
        },
        reason,
      ),
    ).toEqual({ success: false, error: "Elemento non trovato" });
  });
});

describe("exercises and questions", () => {
  it("updates an exercise", async () => {
    services.adminUpdateExercise.mockResolvedValue({
      exerciseId: "exercise-1",
      positionId: "pos-1",
    });
    await adminUpdateExerciseAction(
      "exercise-1",
      { title: "Test", timeLimit: null },
      reason,
    );
    expect(cache.invalidateExerciseCache).toHaveBeenCalledWith({
      exerciseId: "exercise-1",
      positionId: "pos-1",
    });
  });

  it("deletes an exercise and redirects", async () => {
    services.adminDeleteExercise.mockResolvedValue({
      exerciseId: "exercise-1",
      positionId: "pos-1",
    });
    await adminDeleteExerciseAction("exercise-1", reason);
    expect(cache.invalidateExerciseCache).toHaveBeenCalledWith(
      expect.objectContaining({ deleted: true }),
    );
    expect(redirect).toHaveBeenCalledWith("/admin/exercises");
  });

  it("deletes a question and every exercise that linked it", async () => {
    services.adminDeleteQuestion.mockResolvedValue({
      questionId: "q-1",
      exerciseIds: ["exercise-1", "exercise-2"],
    });
    await adminDeleteQuestionAction("q-1", reason);
    expect(cache.invalidateQuestionCache).toHaveBeenCalledWith({
      questionId: "q-1",
    });
    expect(cache.invalidateExerciseCache).toHaveBeenCalledTimes(2);
    expect(redirect).toHaveBeenCalledWith("/admin/questions");
  });
});

describe("application phases, sessions and feedbacks", () => {
  it("updates an application phase", async () => {
    services.adminUpdateApplicationPhase.mockResolvedValue(ref);
    const result = await adminUpdateApplicationPhaseAction(
      "ap-1",
      {
        status: "pending",
        outcome: null,
        reasonId: null,
        note: null,
      },
      reason,
    );
    expect(result).toEqual({ success: true });
    expect(cache.invalidateApplicationProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        applicationId: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        applicationPhaseId: "ap-1",
      }),
    );
  });

  it("deletes an application phase and returns to the application", async () => {
    services.adminDeleteApplicationPhase.mockResolvedValue(ref);
    await adminDeleteApplicationPhaseAction("ap-1", reason);
    expect(redirect).toHaveBeenCalledWith("/admin/applications/app-1");
  });

  it("updates a session", async () => {
    services.adminUpdateSession.mockResolvedValue(ref);
    const values = {
      scheduledAt: "2026-11-18T10:00:00+01:00",
      durationMinutes: 60,
      meetingUrl: null,
      status: "scheduled" as const,
    };
    expect(await adminUpdateSessionAction("sess-1", values, reason)).toEqual({
      success: true,
    });
    expect(cache.invalidateSessionChange).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: "sess-1",
        applicationPhaseId: "ap-1",
        applicationId: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
      }),
    );
  });

  it("deletes a session and redirects", async () => {
    services.adminDeleteSession.mockResolvedValue(ref);
    await adminDeleteSessionAction("sess-1", reason);
    expect(cache.invalidateSessionChange).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: "sess-1" }),
      { deleted: true },
    );
    expect(redirect).toHaveBeenCalledWith("/admin/sessions");
  });

  it("updates a feedback", async () => {
    services.adminUpdateFeedback.mockResolvedValue(ref);
    const result = await adminUpdateFeedbackAction(
      "fb-1",
      {
        notes: null,
        exerciseOutcome: null,
        reopen: true,
      },
      reason,
    );
    expect(result).toEqual({ success: true });
    expect(cache.invalidateFeedbackChange).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: "sess-1",
        applicationPhaseId: "ap-1",
        applicationId: "app-1",
      }),
    );
  });

  it("deletes a feedback and redirects", async () => {
    services.adminDeleteFeedback.mockResolvedValue(ref);
    await adminDeleteFeedbackAction("fb-1", reason);
    expect(cache.invalidateFeedbackChange).toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledWith("/admin/feedbacks");
  });
});
