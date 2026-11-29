import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CacheTags,
  entityTag,
  invalidateApplicationPhaseCache,
  invalidateApplicationPhaseCacheInRouteHandler,
  invalidateAssessmentCache,
  invalidateCandidateCache,
  invalidatePositionCache,
  invalidatePhasePreparationCacheInRouteHandler,
  invalidatePositionPhaseCache,
  invalidateQuizCache,
  invalidateSessionCache,
  invalidateSessionCacheInRouteHandler,
  invalidateSessionFeedbackCache,
} from "@/lib/utils/cache-utils";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("tags", () => {
  it("builds collection and entity tags with the shared separator", () => {
    expect(CacheTags.APPLICATION_PHASES).toBe("application-phases");
    expect(CacheTags.PHASE_SESSIONS).toBe("phase-sessions");
    expect(CacheTags.SESSION_FEEDBACKS).toBe("session-feedbacks");
    expect(entityTag.applicationPhase("ap-1")).toBe("application-phase-ap-1");
    expect(entityTag.phaseSession("sess-1")).toBe("phase-session-sess-1");
    expect(entityTag.positionPhase("phase-1")).toBe("position-phase-phase-1");
  });

  it("never uses a colon as separator", () => {
    expect(entityTag.candidate("c1")).toBe("candidate-c1");
    expect(entityTag.reason("r1")).toBe("reason-r1");
    expect(entityTag.pathTemplate("t1")).toBe("path-template-t1");
  });
});

describe("invalidatePositionCache", () => {
  it("expires the position and its own tag", () => {
    invalidatePositionCache("pos-1");
    expect(updateTag).toHaveBeenCalledWith(CacheTags.POSITIONS);
    expect(updateTag).toHaveBeenCalledWith(entityTag.position("pos-1"));
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/positions/pos-1");
  });

  it("expires the cascaded collections on delete", () => {
    invalidatePositionCache("pos-1", { deleted: true });
    for (const tag of [
      CacheTags.POSITION_PHASES,
      CacheTags.PHASE_PREPARATIONS,
      CacheTags.QUIZZES,
      CacheTags.APPLICATION_PHASES,
      CacheTags.PHASE_SESSIONS,
      CacheTags.SESSION_FEEDBACKS,
    ]) {
      expect(updateTag).toHaveBeenCalledWith(tag);
    }
  });
});

describe("invalidatePositionPhaseCache", () => {
  it("expires the phase, the position and their collections", () => {
    invalidatePositionPhaseCache("pos-1", "phase-1");
    expect(updateTag).toHaveBeenCalledWith(CacheTags.POSITION_PHASES);
    expect(updateTag).toHaveBeenCalledWith(CacheTags.POSITIONS);
    expect(updateTag).toHaveBeenCalledWith(entityTag.positionPhase("phase-1"));
  });
});

describe("invalidateQuizCache", () => {
  it("expires the quiz, its position and the question collection", () => {
    invalidateQuizCache({ quizId: "quiz-1", positionId: "pos-1" });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.QUIZZES);
    expect(updateTag).toHaveBeenCalledWith(CacheTags.QUESTIONS);
    expect(updateTag).toHaveBeenCalledWith(entityTag.quiz("quiz-1"));
    expect(updateTag).toHaveBeenCalledWith(entityTag.position("pos-1"));
  });

  it("expires the cascaded assessments on delete", () => {
    invalidateQuizCache({ quizId: "quiz-1", positionId: "pos-1", deleted: true });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.ASSESSMENTS);
    expect(updateTag).toHaveBeenCalledWith(CacheTags.EVALUATIONS);
  });
});

describe("invalidateCandidateCache", () => {
  it("expires the candidate, its positions and applications", () => {
    invalidateCandidateCache({
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationId: "app-1",
    });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.CANDIDATES);
    expect(updateTag).toHaveBeenCalledWith(entityTag.candidate("cand-1"));
    expect(updateTag).toHaveBeenCalledWith(entityTag.position("pos-1"));
    expect(revalidatePath).toHaveBeenCalledWith(
      "/dashboard/applications/app-1",
    );
  });

  it("expires the cascaded collections on delete", () => {
    invalidateCandidateCache({ candidateId: "cand-1", deleted: true });
    for (const tag of [
      CacheTags.ASSESSMENTS,
      CacheTags.EVALUATIONS,
      CacheTags.APPLICATION_PHASES,
      CacheTags.PHASE_SESSIONS,
      CacheTags.SESSION_FEEDBACKS,
    ]) {
      expect(updateTag).toHaveBeenCalledWith(tag);
    }
  });
});

describe("application phase and session helpers", () => {
  it("expires the phase and its sessions", () => {
    invalidateApplicationPhaseCache({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationPhaseId: "ap-1",
    });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.APPLICATION_PHASES);
    expect(updateTag).toHaveBeenCalledWith(entityTag.applicationPhase("ap-1"));
  });

  it("expires a session and its submitted feedbacks", () => {
    invalidateSessionCache({
      sessionId: "sess-1",
      applicationPhaseId: "ap-1",
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.PHASE_SESSIONS);
    expect(updateTag).toHaveBeenCalledWith(entityTag.phaseSession("sess-1"));
    expect(updateTag).toHaveBeenCalledWith(CacheTags.SESSION_FEEDBACKS);
  });

  it("expires the feedback collections", () => {
    invalidateSessionFeedbackCache({
      sessionId: "sess-1",
      applicationPhaseId: "ap-1",
      applicationId: "app-1",
    });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.SESSION_FEEDBACKS);
    expect(revalidatePath).toHaveBeenCalledWith(
      "/dashboard/sessions/sess-1/feedback",
    );
  });

  it("expires an assessment and its session", () => {
    invalidateAssessmentCache({ assessmentId: "ass-1", sessionId: "sess-1" });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.ASSESSMENTS);
    expect(updateTag).toHaveBeenCalledWith(entityTag.assessment("ass-1"));
  });

  it("expires the cascaded evaluations when an assessment is deleted", () => {
    invalidateAssessmentCache({ assessmentId: "ass-1", deleted: true });
    expect(updateTag).toHaveBeenCalledWith(CacheTags.EVALUATIONS);
  });
});

describe("route-handler variants used by MCP tools", () => {
  const expired = () =>
    vi.mocked(revalidateTag).mock.calls.map(([tag, profile]) => {
      expect(profile).toEqual({ expire: 0 });
      return tag;
    });

  it("expires the preparation tags and paths without updateTag", () => {
    invalidatePhasePreparationCacheInRouteHandler("pos-1", "ph-1");

    expect(updateTag).not.toHaveBeenCalled();
    expect(expired()).toEqual([
      CacheTags.PHASE_PREPARATIONS,
      CacheTags.QUIZZES,
      CacheTags.USERS,
      CacheTags.POSITION_PHASES,
      entityTag.positionPhase("ph-1"),
      entityTag.position("pos-1"),
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/positions/pos-1/phases/ph-1");
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard");
  });

  it("expires the application phase tags and paths", () => {
    invalidateApplicationPhaseCacheInRouteHandler({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationPhaseId: "ap-1",
    });

    expect(updateTag).not.toHaveBeenCalled();
    expect(expired()).toEqual([
      CacheTags.APPLICATION_PHASES,
      CacheTags.CANDIDATES,
      CacheTags.POSITIONS,
      CacheTags.POSITION_PHASES,
      entityTag.candidate("cand-1"),
      entityTag.position("pos-1"),
      entityTag.applicationPhase("ap-1"),
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/applications/app-1");
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/positions/pos-1");
  });

  it("expires the session tags and the session, agenda and application pages", () => {
    invalidateSessionCacheInRouteHandler({
      sessionId: "sess-1",
      applicationPhaseId: "ap-1",
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });

    expect(updateTag).not.toHaveBeenCalled();
    expect(expired()).toEqual([
      CacheTags.PHASE_SESSIONS,
      CacheTags.SESSION_FEEDBACKS,
      entityTag.phaseSession("sess-1"),
    ]);
    for (const path of [
      "/dashboard/sessions/sess-1",
      "/dashboard/sessions/sess-1/live",
      "/dashboard/agenda",
      "/dashboard/applications/app-1",
      "/admin/sessions",
    ]) {
      expect(revalidatePath).toHaveBeenCalledWith(path);
    }
  });
});
