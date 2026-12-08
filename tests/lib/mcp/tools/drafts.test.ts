import { beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  createPosition: vi.fn(),
  publishPositionDraft: vi.fn(),
  saveExercise: vi.fn(),
  savePhasePreparation: vi.fn(),
  scheduleSession: vi.fn(),
  saveSessionQuestions: vi.fn(),
}));
vi.mock("@/lib/services/positions", () => ({
  createPosition: services.createPosition,
  publishPositionDraft: services.publishPositionDraft,
}));
vi.mock("@/lib/services/exercises", () => ({ saveExercise: services.saveExercise }));
vi.mock("@/lib/services/phase-preparations", () => ({
  savePhasePreparation: services.savePhasePreparation,
}));
vi.mock("@/lib/services/sessions", () => ({
  scheduleSession: services.scheduleSession,
  saveSessionQuestions: services.saveSessionQuestions,
}));

const data = vi.hoisted(() => ({
  getPositionById: vi.fn(),
  getPositionFieldOptions: vi.fn(),
  getPhasePreparation: vi.fn(),
  getSchedulingData: vi.fn(),
  getSessionPreparation: vi.fn(),
  getSelectableUsers: vi.fn(),
}));
vi.mock("@/lib/data/positions", () => ({
  getPositionById: data.getPositionById,
}));
vi.mock("@/lib/data/reference-data", () => ({
  getPositionFieldOptions: data.getPositionFieldOptions,
}));
vi.mock("@/lib/data/phase-preparations", () => ({
  getPhasePreparation: data.getPhasePreparation,
}));
vi.mock("@/lib/data/sessions", () => ({
  getSchedulingData: data.getSchedulingData,
  getSessionPreparation: data.getSessionPreparation,
}));
vi.mock("@/lib/data/users", () => ({
  getSelectableUsers: data.getSelectableUsers,
}));

import {
  createPositionDraftTool,
  draftTools,
  openPositionFormTool,
  openExerciseFormTool,
  openScheduleFormTool,
  proposePhasePreparationTool,
  proposeSessionQuestionsTool,
  publishDraftTool,
  savePhasePreparationTool,
  saveExerciseDraftTool,
  saveExerciseTool,
  saveSessionQuestionsTool,
  scheduleSessionTool,
  writeTools,
} from "@/lib/mcp/tools/drafts";

const actor = { userId: "user-1", actorType: "owner" } as never;

const position = {
  id: "pos-1",
  title: "Backend",
  description: null,
  experienceLevel: "senior",
  skills: ["Node.js"],
  softSkills: ["Comunicazione"],
  contractType: null,
  status: "draft",
};

const preparation = {
  positionPhaseId: "ph-1",
  positionId: "pos-1",
  phaseName: "Tecnico",
  phaseType: "technical",
  version: 2,
  items: [
    { id: "i1", kind: "checklist", origin: "manual", text: "Conosce gli stream", order: 1 },
  ],
  interviewers: [{ userId: "user-int", name: "Marco" }],
  exercise: null as { id: string; title: string } | null,
};

const exerciseInput = {
  positionPhaseId: "ph-1",
  title: "Esercizio backend",
  timeLimit: 30,
  questions: [
    {
      type: "open_question" as const,
      question: "Spiega il problema N+1",
      sampleAnswer: "Una query per riga",
      keywords: [],
    },
  ],
};

const schedulingData = {
  applicationPhaseId: "ap-1",
  applicationId: "app-1",
  candidateName: "Elena Ricci",
  positionTitle: "Backend",
  phaseName: "Tecnico",
  positionId: "pos-1",
  positionPhaseId: "ph-1",
  isPrepared: false,
  defaultInterviewerIds: ["user-int"],
  interviewerOptions: [{ id: "user-int", name: "Marco", email: "marco@example.com" }],
  hasActiveSession: false,
  activeSessionId: null as string | null,
};

const scheduledSession = {
  id: "sess-1",
  status: "scheduled",
  candidate: { id: "cand-1", firstName: "Elena", lastName: "Ricci" },
  phase: { id: "ph-1", name: "Tecnico", type: "technical" },
};

const sessionRef = {
  sessionId: "sess-1",
  applicationPhaseId: "ap-1",
  applicationId: "app-1",
  candidateId: "cand-1",
  positionId: "pos-1",
};

beforeEach(() => {
  vi.clearAllMocks();
  data.getPositionById.mockResolvedValue(position);
  data.getPhasePreparation.mockResolvedValue({ ...preparation });
  data.getSelectableUsers.mockResolvedValue([
    { id: "user-int", name: "Marco", actor: "interviewer" },
    { id: "user-owner", name: "Anna", actor: "owner" },
  ]);
});

describe("draft registry", () => {
  it("exposes the draft tools and the confirmed writes, confirmations app-only", () => {
    expect(draftTools.map((tool) => tool.name)).toEqual([
      "open_position_form",
      "create_position_draft",
      "open_exercise_form",
      "save_exercise_draft",
      "save_exercise",
      "propose_phase_preparation",
      "save_phase_preparation",
      "open_schedule_form",
      "propose_session_questions",
      "save_session_questions",
    ]);
    expect(writeTools.map((tool) => tool.name)).toEqual(["publish_draft", "schedule_session"]);
    for (const tool of [
      publishDraftTool,
      saveExerciseTool,
      savePhasePreparationTool,
      scheduleSessionTool,
      saveSessionQuestionsTool,
    ]) {
      expect(tool.appOnly).toBe(true);
    }
    for (const tool of [proposePhasePreparationTool, proposeSessionQuestionsTool, openScheduleFormTool]) {
      expect(tool.appOnly).toBeUndefined();
      expect(tool.readOnly).toBe(true);
    }
  });
});

describe("create_position_draft", () => {
  it("creates a draft and points to the position", async () => {
    services.createPosition.mockResolvedValue({ positionId: "pos-1" });

    const result = await createPositionDraftTool.handler(actor, {
      title: "Backend",
      experienceLevel: "senior",
      skills: ["Node.js"],
      softSkills: ["Comunicazione"],
      contractType: "Tempo indeterminato",
      description: "Ruolo backend",
    });

    expect(services.createPosition).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ title: "Backend" }),
    );
    expect(result.text).toContain("Bozza di posizione creata: Backend");
    expect(result.text).toContain("/dashboard/positions/pos-1");
    expect(result.invalidate).toEqual([{ kind: "position", positionId: "pos-1" }]);
  });
});

describe("open_position_form", () => {
  it("opens the prefilled position form", async () => {
    data.getPositionFieldOptions.mockResolvedValue({
      allSkills: [],
      allSoftSkills: [],
      experienceLevels: ["senior"],
      contractTypes: ["Tempo indeterminato"],
    });

    const result = await openPositionFormTool.handler(actor, { title: "Backend" });

    expect(result.text).toContain("Non è stato creato nulla");
    expect(result.structured).toHaveProperty("widget");
  });
});

describe("open_exercise_form", () => {
  it("refuses an unknown phase", async () => {
    data.getPhasePreparation.mockResolvedValue(null);
    await expect(
      openExerciseFormTool.handler(actor, { positionPhaseId: "missing" }),
    ).rejects.toThrow("Fase non trovata");
  });

  it("refuses a phase that already has its exercise", async () => {
    data.getPhasePreparation.mockResolvedValue({
      ...preparation,
      exercise: { id: "exercise-1", title: "Esercizio Node" },
    });
    await expect(
      openExerciseFormTool.handler(actor, { positionPhaseId: "ph-1" }),
    ).rejects.toThrow("La fase ha già un esercizio");
  });

  it("opens the prefilled parameters of the phase exercise", async () => {
    const result = await openExerciseFormTool.handler(actor, { positionPhaseId: "ph-1" });
    expect(result.text).toContain("Parametri dell'esercizio della fase Tecnico (Backend)");
    expect(result.structured).toMatchObject({
      widget: { phase: { id: "ph-1", name: "Tecnico", type: "Tecnico" } },
    });
  });
});

describe("save_exercise_draft", () => {
  it("shows the preview without saving", async () => {
    const result = await saveExerciseDraftTool.handler(actor, exerciseInput);
    expect(result.text).toContain("Anteprima esercizio (non salvato): Esercizio backend");
    expect(result.text).toContain("Fase: Tecnico · Backend");
    expect(services.saveExercise).not.toHaveBeenCalled();
  });
});

describe("save_exercise", () => {
  it("saves the exercise in its phase and invalidates exercise and preparation", async () => {
    services.saveExercise.mockResolvedValue({ exerciseId: "exercise-1", positionId: "pos-1" });

    const result = await saveExerciseTool.handler(actor, exerciseInput);

    expect(services.saveExercise).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ positionPhaseId: "ph-1" }),
    );
    expect(result.text).toContain("Esercizio salvato: Esercizio backend");
    expect(result.invalidate).toEqual([
      { kind: "exercise", exerciseId: "exercise-1", positionId: "pos-1" },
      { kind: "phase_preparation", positionId: "pos-1", positionPhaseId: "ph-1" },
    ]);
  });
});

describe("propose_phase_preparation", () => {
  it("previews the whole list with the stored version, keeping stored origins", async () => {
    const result = await proposePhasePreparationTool.handler(actor, {
      positionPhaseId: "ph-1",
      items: [
        { kind: "checklist", text: "Conosce gli stream" },
        { kind: "question", text: "Come gestisci il backpressure?" },
      ],
    });

    expect(services.savePhasePreparation).not.toHaveBeenCalled();
    const widget = (result.structured as {
      widget: { draft: string; confirm: { tool: string; arguments: Record<string, unknown> } };
    }).widget;
    expect(widget.draft).toBe("preparation");
    expect(widget.confirm.tool).toBe("save_phase_preparation");
    expect(widget.confirm.arguments).toEqual({
      positionPhaseId: "ph-1",
      version: 2,
      items: [
        { kind: "checklist", text: "Conosce gli stream", origin: "manual" },
        { kind: "question", text: "Come gestisci il backpressure?", origin: "position" },
      ],
      interviewerIds: ["user-int"],
    });
    expect(result.text).toContain("Intervistatori predefiniti: Marco");
  });

  it("accepts the responsible as a default interviewer", async () => {
    await expect(
      proposePhasePreparationTool.handler(actor, {
        positionPhaseId: "ph-1",
        items: [{ kind: "checklist", text: "Conosce gli stream" }],
        interviewerIds: ["user-owner"],
      }),
    ).resolves.toBeDefined();
  });

  it("refuses an unknown default interviewer", async () => {
    await expect(
      proposePhasePreparationTool.handler(actor, {
        positionPhaseId: "ph-1",
        items: [{ kind: "checklist", text: "Conosce gli stream" }],
        interviewerIds: ["user-missing"],
      }),
    ).rejects.toThrow("Intervistatore non valido");
  });
});

describe("save_phase_preparation", () => {
  it("saves through the service and invalidates the preparation", async () => {
    services.savePhasePreparation.mockResolvedValue({ version: 3, positionId: "pos-1" });
    const input = {
      positionPhaseId: "ph-1",
      version: 2,
      items: [{ kind: "checklist" as const, text: "Conosce gli stream", origin: "manual" as const }],
      interviewerIds: ["user-int"],
    };

    const result = await savePhasePreparationTool.handler(actor, input);

    expect(services.savePhasePreparation).toHaveBeenCalledWith(actor, input);
    expect(result.invalidate).toEqual([
      { kind: "phase_preparation", positionId: "pos-1", positionPhaseId: "ph-1" },
    ]);
    expect(result.structured).toMatchObject({ version: 3, widget: { confirm: null } });
  });
});

describe("open_schedule_form", () => {
  it("refuses an unknown application phase", async () => {
    data.getSchedulingData.mockResolvedValue(null);
    await expect(
      openScheduleFormTool.handler(actor, { applicationPhaseId: "missing" }),
    ).rejects.toThrow("Fase della candidatura non trovata");
  });

  it("prefills the default interviewers and warns about an unprepared phase", async () => {
    data.getSchedulingData.mockResolvedValue(schedulingData);

    const result = await openScheduleFormTool.handler(actor, {
      applicationPhaseId: "ap-1",
      scheduledAt: "2026-12-01T10:00:00+01:00",
    });

    expect(result.text).toContain("non blocca la pianificazione");
    expect(services.scheduleSession).not.toHaveBeenCalled();
    expect(result.structured).toMatchObject({
      widget: {
        kind: "schedule-form",
        prefill: {
          scheduledAt: "2026-12-01T10:00:00+01:00",
          durationMinutes: 60,
          interviewerIds: ["user-int"],
        },
        tools: { schedule: "schedule_session" },
        preparationUrl: expect.stringContaining("/dashboard/positions/pos-1/phases/ph-1"),
      },
    });
  });
});

describe("schedule_session", () => {
  it("schedules through the service and invalidates session, phase and application", async () => {
    services.scheduleSession.mockResolvedValue(sessionRef);
    const input = {
      applicationPhaseId: "ap-1",
      scheduledAt: "2026-12-01T10:00:00+01:00",
      durationMinutes: 60,
      meetingUrl: "",
      interviewerIds: ["user-int"],
    };

    const result = await scheduleSessionTool.handler(actor, input);

    expect(services.scheduleSession).toHaveBeenCalledWith(actor, input);
    expect(result.text).toContain("Nessuna email è stata inviata");
    expect(result.invalidate).toEqual([
      { kind: "session", ...sessionRef },
      {
        kind: "application_phase",
        applicationId: "app-1",
        candidateId: "cand-1",
        positionId: "pos-1",
        applicationPhaseId: "ap-1",
      },
      { kind: "candidate", candidateId: "cand-1", positionId: "pos-1", applicationId: "app-1" },
    ]);
  });
});

describe("personalized session questions", () => {
  const input = {
    sessionId: "sess-1",
    questions: [{ text: "Raccontami il progetto X", origin: "cv" as const, sourceRef: "Progetto X" }],
  };

  it("previews without saving", async () => {
    data.getSessionPreparation.mockResolvedValue(scheduledSession);

    const result = await proposeSessionQuestionsTool.handler(actor, input);

    expect(services.saveSessionQuestions).not.toHaveBeenCalled();
    expect(result.structured).toMatchObject({
      widget: { draft: "session-questions", confirm: { tool: "save_session_questions" } },
    });
  });

  it("refuses a session that is no longer scheduled", async () => {
    data.getSessionPreparation.mockResolvedValue({ ...scheduledSession, status: "in_progress" });
    await expect(proposeSessionQuestionsTool.handler(actor, input)).rejects.toThrow(
      "Le domande personalizzate si modificano solo prima della sessione",
    );
    await expect(saveSessionQuestionsTool.handler(actor, input)).rejects.toThrow(
      "Le domande personalizzate si modificano solo prima della sessione",
    );
    expect(services.saveSessionQuestions).not.toHaveBeenCalled();
  });

  it("saves through the service and invalidates the session", async () => {
    data.getSessionPreparation.mockResolvedValue(scheduledSession);
    services.saveSessionQuestions.mockResolvedValue(sessionRef);

    const result = await saveSessionQuestionsTool.handler(actor, input);

    expect(services.saveSessionQuestions).toHaveBeenCalledWith(actor, input);
    expect(result.invalidate?.[0]).toEqual({ kind: "session", ...sessionRef });
  });
});

describe("publish_draft", () => {
  it("publishes a position draft", async () => {
    services.publishPositionDraft.mockResolvedValue({ positionId: "pos-1" });
    data.getPositionById.mockResolvedValue({ ...position, status: "open" });

    const result = await publishDraftTool.handler(actor, {
      kind: "position",
      id: "pos-1",
    });

    expect(result.text).toContain("Posizione pubblicata: Backend");
    expect(result.invalidate).toEqual([{ kind: "position", positionId: "pos-1" }]);
    expect(result.auditSummary).toBe("position=pos-1 published");
  });
});
