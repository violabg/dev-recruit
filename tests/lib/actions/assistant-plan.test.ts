import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  createPosition: vi.fn(),
  updatePosition: vi.fn(),
  updatePositionStatus: vi.fn(),
  addPositionPhase: vi.fn(),
  updatePositionPhase: vi.fn(),
  savePhasePreparation: vi.fn(),
  createCandidate: vi.fn(),
  updateCandidate: vi.fn(),
  addCandidatesToPosition: vi.fn(),
  triageApplication: vi.fn(),
  updateApplicationPracticalInfo: vi.fn(),
  requireOpenPosition: vi.fn(),
  scheduleSession: vi.fn(),
  rescheduleSession: vi.fn(),
  saveSessionQuestions: vi.fn(),
  setCandidateNotified: vi.fn(),
  createPreset: vi.fn(),
  createReferenceData: vi.fn(),
  getPositionById: vi.fn(),
  getPositionPhases: vi.fn(),
  getPhasePreparation: vi.fn(),
  getSessionPreparationFor: vi.fn(),
  invalidatePositionCache: vi.fn(),
  invalidatePositionPhaseCache: vi.fn(),
  invalidatePhasePreparationCache: vi.fn(),
  invalidateCandidateCache: vi.fn(),
  invalidateApplicationProgress: vi.fn(),
  invalidateSessionChange: vi.fn(),
  invalidatePresetCache: vi.fn(),
  invalidateReferenceDataCache: vi.fn(),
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
  updatePositionPhase: mocks.updatePositionPhase,
}));
vi.mock("@/lib/services/phase-preparations", () => ({
  savePhasePreparation: mocks.savePhasePreparation,
}));
vi.mock("@/lib/services/applications", () => ({
  addCandidatesToPosition: mocks.addCandidatesToPosition,
  triageApplication: mocks.triageApplication,
  updateApplicationPracticalInfo: mocks.updateApplicationPracticalInfo,
}));
vi.mock("@/lib/services/candidates", () => ({
  createCandidate: mocks.createCandidate,
  updateCandidate: mocks.updateCandidate,
  requireOpenPosition: mocks.requireOpenPosition,
}));
vi.mock("@/lib/services/sessions", () => ({
  scheduleSession: mocks.scheduleSession,
  rescheduleSession: mocks.rescheduleSession,
  saveSessionQuestions: mocks.saveSessionQuestions,
}));
vi.mock("@/lib/services/candidate-notice", () => ({
  setCandidateNotified: mocks.setCandidateNotified,
}));
vi.mock("@/lib/services/presets", () => ({
  createPreset: mocks.createPreset,
}));
vi.mock("@/lib/services/reference-data", () => ({
  createReferenceData: mocks.createReferenceData,
}));
vi.mock("@/lib/data/positions", () => ({
  getPositionById: mocks.getPositionById,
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
  invalidateApplicationProgress: mocks.invalidateApplicationProgress,
  invalidateSessionChange: mocks.invalidateSessionChange,
  invalidatePresetCache: mocks.invalidatePresetCache,
  invalidateReferenceDataCache: mocks.invalidateReferenceDataCache,
}));

import { executeAssistantPlanStepAction } from "@/lib/actions/assistant-plan";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import {
  assistantPlanSchema,
  resolvePlanReference,
} from "@/lib/schemas/assistant-plan";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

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
  vi.mocked(prisma.$transaction).mockImplementation(async (callback: unknown) =>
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
  const move = (params: Record<string, unknown>) =>
    executeAssistantPlanStepAction({
      step: {
        id: "s1",
        label: "Sposta la sessione",
        action: "reschedule_session",
        params: { sessionId: "sess-1", ...params },
      },
      priorOutputs: {},
    });

  it("keeps what a move does not name: link, duration and panel", async () => {
    mocks.getSessionPreparationFor.mockResolvedValue({
      scheduledAt: new Date("2026-12-21T09:00:00Z"),
      durationMinutes: 90,
      meetingUrl: "https://meet.example.com/room",
      interviewers: [{ userId: "user-int", name: "Giulia" }],
    });
    mocks.rescheduleSession.mockResolvedValue({ sessionId: "sess-1" });

    await move({ scheduledAt: "2026-12-22T11:00:00+01:00" });
    expect(mocks.rescheduleSession).toHaveBeenLastCalledWith(
      expect.anything(),
      {
        sessionId: "sess-1",
        scheduledAt: "2026-12-22T11:00:00+01:00",
        durationMinutes: 90,
        meetingUrl: "https://meet.example.com/room",
        interviewerIds: ["user-int"],
      },
    );

    await move({ meetingUrl: "" });
    expect(mocks.rescheduleSession).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({
        scheduledAt: "2026-12-21T09:00:00.000Z",
        meetingUrl: "",
      }),
    );
  });

  it("refuses a move that changes nothing or an unknown session", async () => {
    expect((await move({})).success).toBe(false);
    mocks.getSessionPreparationFor.mockResolvedValue(null);
    expect(await move({ durationMinutes: 30 })).toMatchObject({
      success: false,
      error: "Sessione non trovata",
    });
    expect(mocks.rescheduleSession).not.toHaveBeenCalled();
  });

  it("marks the candidate as told and refreshes them", async () => {
    mocks.setCandidateNotified.mockResolvedValue({ candidateId: "cand-1" });
    const result = await executeAssistantPlanStepAction({
      step: {
        id: "s1",
        label: "Segna come avvisato",
        action: "mark_candidate_notified",
        params: { applicationId: "app-1" },
      },
      priorOutputs: {},
    });
    expect(result.success).toBe(true);
    expect(mocks.setCandidateNotified).toHaveBeenCalledWith(expect.anything(), {
      applicationId: "app-1",
      notified: true,
    });
    expect(mocks.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
    });
  });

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

    expect(mocks.requireOpenPosition).toHaveBeenCalledWith(db, "pos-1");
    expect(mocks.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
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
    expect(mocks.invalidateApplicationProgress).toHaveBeenCalledWith({
      candidateId: "cand-1",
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

  it("updates, closes, reopens a position and updates a phase", async () => {
    mocks.getPositionById.mockResolvedValue({
      id: "pos-1",
      title: "Old Title",
      description: "Desc",
      engagementType: "internal",
      experienceLevel: "Mid",
      skills: ["TS"],
      softSkills: [],
      contractType: "Indeterminato",
      ownerId: "user-owner",
    });
    mocks.updatePosition.mockResolvedValue({ id: "pos-1" });
    mocks.updatePositionStatus.mockResolvedValue({ id: "pos-1" });
    mocks.updatePositionPhase.mockResolvedValue({ id: "ph-1", positionId: "pos-1" });

    const upd = await executeAssistantPlanStepAction({
      step: {
        id: "s1",
        label: "Aggiorna titolo",
        action: "update_position",
        params: { positionId: "pos-1", title: "Senior Backend" },
      },
      priorOutputs: {},
    });
    expect(upd.success).toBe(true);
    expect(mocks.updatePosition).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      "pos-1",
      expect.objectContaining({ title: "Senior Backend" }),
    );

    const closed = await executeAssistantPlanStepAction({
      step: {
        id: "s2",
        label: "Chiudi",
        action: "close_position",
        params: { positionId: "pos-1" },
      },
      priorOutputs: {},
    });
    expect(closed.success).toBe(true);
    expect(mocks.updatePositionStatus).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      "pos-1",
      "closed",
    );

    const reopened = await executeAssistantPlanStepAction({
      step: {
        id: "s3",
        label: "Riapri",
        action: "reopen_position",
        params: { positionId: "pos-1" },
      },
      priorOutputs: {},
    });
    expect(reopened.success).toBe(true);
    expect(mocks.updatePositionStatus).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      "pos-1",
      "open",
    );

    const phaseUpd = await executeAssistantPlanStepAction({
      step: {
        id: "s4",
        label: "Rinomina fase",
        action: "update_position_phase",
        params: {
          positionPhaseId: "ph-1",
          name: "Colloquio Architettura",
          type: "technical",
        },
      },
      priorOutputs: {},
    });
    expect(phaseUpd.success).toBe(true);
    expect(mocks.updatePositionPhase).toHaveBeenCalledWith(
      { userId: "user-owner", role: "user" },
      "ph-1",
      { name: "Colloquio Architettura", type: "technical" },
    );
  });

  it("creates and updates candidates, reschedules sessions, updates practical info, creates preset and reference data", async () => {
    mocks.createCandidate.mockResolvedValue({
      candidateId: "cand-9",
      positionIds: ["pos-1"],
    });
    vi.mocked(prisma.application.findMany).mockResolvedValue([
      { id: "app-9", positionId: "pos-1" },
    ] as never);
    mocks.updateCandidate.mockResolvedValue({
      positionIds: ["pos-1"],
    });
    mocks.rescheduleSession.mockResolvedValue({
      sessionId: "sess-1",
      applicationId: "app-9",
      applicationPhaseId: "ap-9",
      candidateId: "cand-9",
      positionId: "pos-1",
    });
    mocks.updateApplicationPracticalInfo.mockResolvedValue({
      applicationId: "app-9",
      candidateId: "cand-9",
      positionId: "pos-1",
    });
    mocks.createPreset.mockResolvedValue({ id: "preset-9" });
    mocks.createReferenceData.mockResolvedValue({
      id: "ref-9",
      label: "Rust",
      category: "programmingLanguage",
    });

    const createdCand = await executeAssistantPlanStepAction({
      step: {
        id: "s1",
        label: "Crea candidato",
        action: "create_candidate",
        params: {
          firstName: "Ada",
          lastName: "Lovelace",
          email: "ada@example.com",
          positionIds: ["pos-1"],
        },
      },
      priorOutputs: {},
    });
    expect(createdCand.success).toBe(true);
    if (!createdCand.success) return;
    expect(createdCand.data.candidateId).toBe("cand-9");
    expect(createdCand.data.applicationId).toBe("app-9");

    const updatedCand = await executeAssistantPlanStepAction({
      step: {
        id: "s2",
        label: "Aggiorna candidato",
        action: "update_candidate",
        params: {
          candidateId: "$step:s1.candidateId",
          doNotContact: true,
          doNotContactNote: "Su richiesta",
        },
      },
      priorOutputs: { s1: createdCand.data },
    });
    expect(updatedCand.success).toBe(true);
    expect(mocks.updateCandidate).toHaveBeenCalledWith(
      "cand-9",
      expect.objectContaining({ doNotContact: true }),
      null,
    );

    mocks.getSessionPreparationFor.mockResolvedValue({
      scheduledAt: new Date("2026-12-21T09:00:00Z"),
      durationMinutes: 90,
      meetingUrl: "https://meet.example.com/room",
      interviewers: [{ userId: "user-old", name: "Giulia" }],
    });
    const rescheduled = await executeAssistantPlanStepAction({
      step: {
        id: "s3",
        label: "Riprogramma sessione",
        action: "reschedule_session",
        params: {
          sessionId: "sess-1",
          scheduledAt: "2026-12-22T11:00:00+01:00",
          durationMinutes: 45,
          interviewerIds: ["user-int"],
        },
      },
      priorOutputs: {},
    });
    expect(rescheduled.success).toBe(true);

    const practical = await executeAssistantPlanStepAction({
      step: {
        id: "s4",
        label: "Aggiorna info pratiche",
        action: "update_practical_info",
        params: {
          applicationId: "$step:s1.applicationId",
          practicalInfo: { noticePeriod: "1 mese", expectedCompensation: 50000 },
        },
      },
      priorOutputs: { s1: createdCand.data },
    });
    expect(practical.success).toBe(true);

    mocks.requireUser.mockResolvedValue(interviewerUser);
    const presetRes = await executeAssistantPlanStepAction({
      step: {
        id: "s5",
        label: "Crea preset",
        action: "create_preset",
        params: {
          name: "rust-ownership",
          label: "Rust Ownership",
          icon: "Code",
          questionType: "open_question",
          tags: ["Rust"],
          difficulty: 4,
        },
      },
      priorOutputs: {},
    });
    expect(presetRes.success).toBe(true);
    expect(mocks.invalidatePresetCache).toHaveBeenCalled();

    const refRes = await executeAssistantPlanStepAction({
      step: {
        id: "s6",
        label: "Aggiungi linguaggio Rust",
        action: "create_reference_data",
        params: {
          category: "programmingLanguage",
          label: "Rust",
          confirmed: true,
        },
      },
      priorOutputs: {},
    });
    expect(refRes.success).toBe(true);
    expect(mocks.invalidateReferenceDataCache).toHaveBeenCalled();
  });
});
