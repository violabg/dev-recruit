import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  createPosition: vi.fn(),
  updatePosition: vi.fn(),
  updatePositionStatus: vi.fn(),
  addPositionPhase: vi.fn(),
  savePhasePreparation: vi.fn(),
  addCandidatesToPosition: vi.fn(),
  triageApplication: vi.fn(),
  requireOpenPosition: vi.fn(),
  scheduleSession: vi.fn(),
  saveSessionQuestions: vi.fn(),
  getPositionPhases: vi.fn(),
  getPhasePreparation: vi.fn(),
  getSessionPreparationFor: vi.fn(),
  invalidatePositionCache: vi.fn(),
  invalidatePositionPhaseCache: vi.fn(),
  invalidatePhasePreparationCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
  invalidateApplicationPhaseCache: vi.fn(),
  invalidateSessionChange: vi.fn(),
}));

vi.mock("@/lib/auth-server", () => ({
  requireUser: mocks.requireUser,
}));
vi.mock("@/lib/services/positions", () => ({
  createPosition: mocks.createPosition,
  updatePosition: mocks.updatePosition,
  updatePositionStatus: mocks.updatePositionStatus,
}));
vi.mock("@/lib/services/position-phases", () => ({
  addPositionPhase: mocks.addPositionPhase,
}));
vi.mock("@/lib/services/phase-preparations", () => ({
  savePhasePreparation: mocks.savePhasePreparation,
}));
vi.mock("@/lib/services/applications", () => ({
  addCandidatesToPosition: mocks.addCandidatesToPosition,
  triageApplication: mocks.triageApplication,
}));
vi.mock("@/lib/services/candidates", () => ({
  requireOpenPosition: mocks.requireOpenPosition,
}));
vi.mock("@/lib/services/sessions", () => ({
  scheduleSession: mocks.scheduleSession,
  saveSessionQuestions: mocks.saveSessionQuestions,
}));
vi.mock("@/lib/data/position-phases", () => ({
  getPositionPhases: mocks.getPositionPhases,
}));
vi.mock("@/lib/data/phase-preparations", () => ({
  getPhasePreparation: mocks.getPhasePreparation,
}));
vi.mock("@/lib/data/sessions", () => ({
  getSessionPreparationFor: mocks.getSessionPreparationFor,
}));
vi.mock("@/lib/utils/cache-utils", () => ({
  invalidatePositionCache: mocks.invalidatePositionCache,
  invalidatePositionPhaseCache: mocks.invalidatePositionPhaseCache,
  invalidatePhasePreparationCache: mocks.invalidatePhasePreparationCache,
  invalidateCandidateCache: mocks.invalidateCandidateCache,
  invalidateApplicationPhaseCache: mocks.invalidateApplicationPhaseCache,
  invalidateSessionChange: mocks.invalidateSessionChange,
}));

import { executeAssistantPlanStepAction } from "@/lib/actions/assistant-plan";
import prisma from "@/lib/prisma";
import {
  assistantPlanSchema,
  resolvePlanReference,
} from "@/lib/schemas/assistant-plan";

const ownerUser = {
  id: "user-owner",
  actor: "owner" as const,
  name: "Anna Conti",
  email: "anna@example.com",
};

const interviewerUser = {
  id: "user-int",
  actor: "interviewer" as const,
  name: "Giulia Bianchi",
  email: "giulia@example.com",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireUser.mockResolvedValue(ownerUser);
  vi.mocked(prisma.$transaction).mockImplementation(async (callback) =>
    (callback as (tx: unknown) => Promise<unknown>)(prisma),
  );
});

describe("resolvePlanReference", () => {
  const prior = {
    s1: {
      positionId: "pos-1",
      phases: [
        { positionPhaseId: "ph-1", name: "Conoscitivo", type: "screening", order: 1 },
        { positionPhaseId: "ph-2", name: "Sessione tecnica", type: "technical", order: 2 },
      ],
    },
    s3: {
      positionId: "pos-1",
      createdApplications: [
        { candidateId: "cand-1", applicationId: "app-1" },
        { candidateId: "cand-2", applicationId: "app-2" },
      ],
    },
    s4: {
      applicationId: "app-1",
      applicationPhaseId: "ap-1",
    },
  };

  it("returns literal IDs unchanged", () => {
    expect(resolvePlanReference("pos-99", prior)).toEqual({
      ok: true,
      value: "pos-99",
    });
  });

  it("resolves position, phase by name/index, candidate application and application phase", () => {
    expect(resolvePlanReference("$step:s1.positionId", prior)).toEqual({
      ok: true,
      value: "pos-1",
    });
    expect(resolvePlanReference("$step:s1.phaseByName:tecnica", prior)).toEqual({
      ok: true,
      value: "ph-2",
    });
    expect(resolvePlanReference("$step:s1.phaseByIndex:0", prior)).toEqual({
      ok: true,
      value: "ph-1",
    });
    expect(
      resolvePlanReference("$step:s3.applicationByCandidate:cand-2", prior),
    ).toEqual({ ok: true, value: "app-2" });
    expect(resolvePlanReference("$step:s4.applicationPhaseId", prior)).toEqual({
      ok: true,
      value: "ap-1",
    });
  });

  it("reports missing prior steps cleanly", () => {
    const res = resolvePlanReference("$step:s9.positionId", prior);
    expect(res.ok).toBe(false);
  });
});

describe("assistantPlanSchema", () => {
  it("rejects duplicate step IDs", () => {
    const parsed = assistantPlanSchema.safeParse({
      title: "Piano test",
      summary: "Riepilogo",
      steps: [
        {
          id: "s1",
          label: "Pubblica posizione",
          action: "publish_position",
          params: { positionId: "pos-1" },
        },
        {
          id: "s1",
          label: "Pubblica di nuovo",
          action: "publish_position",
          params: { positionId: "pos-1" },
        },
      ],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("executeAssistantPlanStepAction", () => {
  it("creates a position with extended details, invalidates cache, and returns its phases", async () => {
    mocks.createPosition.mockResolvedValue({ positionId: "pos-new" });
    mocks.updatePosition.mockResolvedValue(undefined);
    mocks.getPositionPhases.mockResolvedValue([
      { id: "ph-1", name: "Conoscitivo", type: "screening", order: 1 },
      { id: "ph-2", name: "Tecnico", type: "technical", order: 2 },
    ]);

    const result = await executeAssistantPlanStepAction({
      step: {
        id: "s1",
        label: "Crea posizione Frontend",
        action: "create_position",
        params: {
          title: "Frontend Developer",
          engagementType: "internal",
          pathTemplateId: "tpl-1",
          experienceLevel: "Senior",
          skills: ["React", "TypeScript"],
        },
      },
      priorOutputs: {},
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(mocks.createPosition).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      expect.objectContaining({
        title: "Frontend Developer",
        engagementType: "internal",
        pathTemplateId: "tpl-1",
      }),
    );
    expect(mocks.updatePosition).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      "pos-new",
      expect.objectContaining({
        ownerId: "user-owner",
        experienceLevel: "Senior",
        skills: ["React", "TypeScript"],
      }),
    );
    expect(mocks.invalidatePositionCache).toHaveBeenCalledWith("pos-new");
    expect(mocks.invalidatePositionPhaseCache).toHaveBeenCalledWith("pos-new");
    expect(result.data.positionId).toBe("pos-new");
    expect(result.data.phases).toHaveLength(2);
  });

  it("blocks interviewers from creating or publishing positions", async () => {
    mocks.requireUser.mockResolvedValue(interviewerUser);

    const result = await executeAssistantPlanStepAction({
      step: {
        id: "s1",
        label: "Pubblica posizione",
        action: "publish_position",
        params: { positionId: "pos-1" },
      },
      priorOutputs: {},
    });

    expect(result).toEqual({
      success: false,
      error: "Accesso non disponibile",
    });
    expect(mocks.updatePositionStatus).not.toHaveBeenCalled();
  });

  it("merges new interviewers and items onto an existing phase preparation without wiping prior ones", async () => {
    mocks.getPhasePreparation.mockResolvedValue({
      positionPhaseId: "ph-2",
      positionId: "pos-1",
      phaseName: "Tecnico",
      phaseType: "technical",
      version: 3,
      items: [
        { id: "i1", kind: "checklist", origin: "manual", text: "Conosce React", order: 0 },
      ],
      interviewers: [{ userId: "user-existing", name: "Marco" }],
      exercise: null,
    });
    mocks.savePhasePreparation.mockResolvedValue({
      version: 4,
      positionId: "pos-1",
    });

    const result = await executeAssistantPlanStepAction({
      step: {
        id: "s2",
        label: "Prepara fase tecnica",
        action: "prepare_phase",
        params: {
          positionPhaseId: "$step:s1.phaseByName:Tecnico",
          addInterviewerIds: ["user-int", "user-existing"],
          addChecklistItems: ["Conosce React", "Architettura componenti"],
          addQuestions: ["Come gestisci lo stato asincrono?"],
        },
      },
      priorOutputs: {
        s1: {
          positionId: "pos-1",
          phases: [
            { positionPhaseId: "ph-2", name: "Tecnico", type: "technical", order: 2 },
          ],
        },
      },
    });

    expect(result.success).toBe(true);
    expect(mocks.savePhasePreparation).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      {
        positionPhaseId: "ph-2",
        version: 3,
        items: [
          { kind: "checklist", origin: "manual", text: "Conosce React" },
          { kind: "checklist", origin: "manual", text: "Architettura componenti" },
          { kind: "question", origin: "manual", text: "Come gestisci lo stato asincrono?" },
        ],
        interviewerIds: ["user-existing", "user-int"],
      },
    );
    expect(mocks.invalidatePhasePreparationCache).toHaveBeenCalledWith(
      "pos-1",
      "ph-2",
    );
  });

  it("associates candidates via transaction and returns created applications for chaining", async () => {
    mocks.requireOpenPosition.mockResolvedValue(undefined);
    mocks.addCandidatesToPosition.mockResolvedValue({
      created: [{ candidateId: "cand-1", applicationId: "app-1" }],
      skipped: [],
    });

    const result = await executeAssistantPlanStepAction({
      step: {
        id: "s3",
        label: "Associa Mario Rossi",
        action: "add_candidates_to_position",
        params: {
          positionId: "$step:s1.positionId",
          candidateIds: ["cand-1"],
        },
      },
      priorOutputs: { s1: { positionId: "pos-1" } },
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(mocks.requireOpenPosition).toHaveBeenCalledWith(prisma, "pos-1");
    expect(mocks.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationId: "app-1",
    });
    expect(result.data.applicationId).toBe("app-1");
    expect(result.data.createdApplications).toEqual([
      { candidateId: "cand-1", applicationId: "app-1" },
    ]);
  });

  it("appends personalized questions to a scheduled session for an interviewer", async () => {
    mocks.requireUser.mockResolvedValue(interviewerUser);
    mocks.getSessionPreparationFor.mockResolvedValue({
      id: "sess-1",
      personalizedQuestions: [
        { id: "q1", text: "Domanda esistente", order: 0, origin: "manual", sourceRef: null },
      ],
    });
    mocks.saveSessionQuestions.mockResolvedValue({
      sessionId: "sess-1",
      applicationId: "app-1",
      applicationPhaseId: "ap-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });

    const result = await executeAssistantPlanStepAction({
      step: {
        id: "s1",
        label: "Aggiungi domande dal CV",
        action: "save_session_questions",
        params: {
          sessionId: "sess-1",
          mode: "append",
          questions: [
            { text: "Approfondisci Next.js App Router", origin: "cv", sourceRef: "Progetto X" },
          ],
        },
      },
      priorOutputs: {},
    });

    expect(result.success).toBe(true);
    expect(mocks.saveSessionQuestions).toHaveBeenCalledWith(
      { userId: "user-int", role: "user" },
      {
        sessionId: "sess-1",
        questions: [
          { text: "Domanda esistente", origin: "manual", sourceRef: undefined },
          { text: "Approfondisci Next.js App Router", origin: "cv", sourceRef: "Progetto X" },
        ],
      },
    );
    expect(mocks.invalidateSessionChange).toHaveBeenCalled();
  });

  it("advances triage and chains applicationPhaseId into schedule_session", async () => {
    mocks.triageApplication.mockResolvedValue({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      stage: "in_phases",
      applicationPhaseId: "ap-1",
    });
    mocks.scheduleSession.mockResolvedValue({
      sessionId: "sess-9",
      applicationId: "app-1",
      applicationPhaseId: "ap-1",
      candidateId: "cand-1",
      positionId: "pos-1",
    });

    const triageResult = await executeAssistantPlanStepAction({
      step: {
        id: "s4",
        label: "Passa Mario in selezione",
        action: "advance_triage",
        params: { applicationId: "$step:s3.applicationId", note: "Profilo idoneo" },
      },
      priorOutputs: {
        s3: { createdApplications: [{ candidateId: "cand-1", applicationId: "app-1" }] },
      },
    });

    expect(triageResult.success).toBe(true);
    if (!triageResult.success) return;
    expect(mocks.triageApplication).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      {
        applicationId: "app-1",
        outcome: "in_selection",
        note: "Profilo idoneo",
      },
    );
    expect(triageResult.data.applicationPhaseId).toBe("ap-1");
    expect(mocks.invalidateApplicationPhaseCache).toHaveBeenCalledWith({
      applicationId: "app-1",
      candidateId: "cand-1",
      positionId: "pos-1",
      applicationPhaseId: "ap-1",
    });

    const sessionResult = await executeAssistantPlanStepAction({
      step: {
        id: "s5",
        label: "Pianifica prima sessione",
        action: "schedule_session",
        params: {
          applicationPhaseId: "$step:s4.applicationPhaseId",
          scheduledAt: "2026-12-15T15:00:00+01:00",
          durationMinutes: 60,
          interviewerIds: ["user-int"],
        },
      },
      priorOutputs: { s4: triageResult.data },
    });

    expect(sessionResult.success).toBe(true);
    expect(mocks.scheduleSession).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      {
        applicationPhaseId: "ap-1",
        scheduledAt: "2026-12-15T15:00:00+01:00",
        durationMinutes: 60,
        interviewerIds: ["user-int"],
        meetingUrl: undefined,
      },
    );
    expect(mocks.invalidateSessionChange).toHaveBeenCalled();
  });
});
