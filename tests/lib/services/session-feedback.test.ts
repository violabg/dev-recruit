import { beforeEach, describe, expect, it, vi } from "vitest";
import { databaseOver } from "@/tests/mocks/memory-db";

const prismaMock = vi.hoisted(() => ({
  phaseSession: { findUnique: vi.fn() },
  sessionInterviewer: { findUnique: vi.fn() },
  sessionFeedback: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  sessionFeedbackItem: { updateMany: vi.fn() },
  phasePreparation: { findUnique: vi.fn() },
  exerciseAttempt: { findUnique: vi.fn() },
  exercise: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

const refreshPhaseStatus = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/application-phases", () => ({ refreshPhaseStatus }));

import {
  createFeedbackDrafts,
  saveFeedbackDraft,
  submitFeedback,
} from "@/lib/services/session-feedback";

type Tx = typeof prismaMock;
const asTx = (tx: Tx) => databaseOver(tx);
const actor = { userId: "user-1", role: "user" as const };

const sessionRow = (overrides: Record<string, unknown> = {}) => ({
  id: "sess-1",
  status: "in_progress",
  applicationPhaseId: "ap-1",
  scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
  interviewers: [{ userId: "user-1" }, { userId: "user-2" }],
  applicationPhase: {
    applicationId: "app-1",
    positionPhaseId: "phase-1",
    application: { candidateId: "cand-1", positionId: "pos-1" },
  },
  ...overrides,
});

const input = {
  sessionId: "sess-1",
  items: [{ id: "item-1", checked: true, note: "Nota" }],
  notes: "Riscontro",
};

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation((fn: (tx: Tx) => unknown) =>
    fn(prismaMock),
  );
  refreshPhaseStatus.mockResolvedValue("awaiting_decision");
});

describe("createFeedbackDrafts", () => {
  it("refuses an unknown session", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(null);
    await expect(
      createFeedbackDrafts(asTx(prismaMock), "missing"),
    ).rejects.toThrow("Sessione non trovata");
  });

  it("creates one draft per panel member with the phase and session items", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue({
      id: "sess-1",
      applicationPhase: { positionPhaseId: "phase-1" },
      interviewers: [{ userId: "user-1" }, { userId: "user-2" }],
      questions: [{ id: "q-1", text: "Domanda personalizzata" }],
    });
    prismaMock.phasePreparation.findUnique.mockResolvedValue({
      items: [
        { id: "pi-1", kind: "checklist", text: "Verifica il CV" },
        { id: "pi-2", kind: "question", text: "Racconta un progetto" },
      ],
    });
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(null);
    prismaMock.sessionFeedback.create
      .mockResolvedValueOnce({ id: "fb-1" })
      .mockResolvedValueOnce({ id: "fb-2" });

    await createFeedbackDrafts(asTx(prismaMock), "sess-1");

    expect(prismaMock.sessionFeedback.create).toHaveBeenNthCalledWith(1, {
      data: {
        sessionId: "sess-1",
        interviewerId: "user-1",
        items: {
          create: [
            {
              source: "phase",
              sourceItemId: "pi-1",
              kind: "checklist",
              text: "Verifica il CV",
              order: 0,
            },
            {
              source: "phase",
              sourceItemId: "pi-2",
              kind: "question",
              text: "Racconta un progetto",
              order: 1,
            },
            {
              source: "session",
              sourceItemId: "q-1",
              kind: "question",
              text: "Domanda personalizzata",
              order: 2,
            },
          ],
        },
      },
    });
  });

  it("keeps an existing draft untouched", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue({
      id: "sess-1",
      applicationPhase: { positionPhaseId: "phase-1" },
      interviewers: [{ userId: "user-1" }],
      questions: [],
    });
    prismaMock.phasePreparation.findUnique.mockResolvedValue(null);
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({ id: "fb-old" });

    await createFeedbackDrafts(asTx(prismaMock), "sess-1");

    expect(prismaMock.sessionFeedback.create).not.toHaveBeenCalled();
  });
});

describe("saveFeedbackDraft", () => {
  it("refuses a user outside the panel", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue(null);
    await expect(saveFeedbackDraft(actor, input)).rejects.toThrow(
      "Non partecipi a questa sessione",
    );
  });

  it("refuses before the session starts", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue({ id: "si-1" });
    prismaMock.sessionFeedback.findUnique.mockResolvedValue(null);
    await expect(saveFeedbackDraft(actor, input)).rejects.toThrow(
      "La sessione non è ancora iniziata",
    );
  });

  it("refuses a submitted feedback", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue({ id: "si-1" });
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({
      id: "fb-1",
      status: "submitted",
    });
    await expect(saveFeedbackDraft(actor, input)).rejects.toThrow(
      "I riscontri sono già stati inviati",
    );
  });

  it("refuses a session that is not in progress or completed", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "scheduled" }),
    );
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue({ id: "si-1" });
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({
      id: "fb-1",
      status: "draft",
    });
    await expect(saveFeedbackDraft(actor, input)).rejects.toThrow(
      "Operazione non consentita nello stato attuale della sessione",
    );
  });

  it("saves notes, outcome, practical information and item ticks", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue({ id: "si-1" });
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({
      id: "fb-1",
      status: "draft",
    });

    const result = await saveFeedbackDraft(actor, {
      ...input,
      exerciseOutcome: "positive",
      practicalInfo: { expectedCompensation: 40000, workMode: "hybrid" },
    });

    expect(prismaMock.sessionFeedback.update).toHaveBeenCalledWith({
      where: { id: "fb-1" },
      data: {
        notes: "Riscontro",
        exerciseOutcome: "positive",
        practicalInfo: { expectedCompensation: 40000, workMode: "hybrid" },
      },
    });
    expect(prismaMock.sessionFeedbackItem.updateMany).toHaveBeenCalledWith({
      where: { id: "item-1", feedbackId: "fb-1" },
      data: { checked: true, note: "Nota" },
    });
    expect(result).toMatchObject({ sessionId: "sess-1", feedbackId: "fb-1" });
  });
});

describe("submitFeedback", () => {
  const sent = { ...input, opinion: "yes" as const };
  const draft = () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "completed" }),
    );
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue({ id: "si-1" });
    prismaMock.sessionFeedback.findUnique.mockResolvedValue({
      id: "fb-1",
      status: "draft",
    });
  };

  it("refuses a user outside the panel", async () => {
    prismaMock.phaseSession.findUnique.mockResolvedValue(
      sessionRow({ status: "completed" }),
    );
    prismaMock.sessionInterviewer.findUnique.mockResolvedValue(null);
    await expect(submitFeedback(actor, sent)).rejects.toThrow(
      "Non partecipi a questa sessione",
    );
  });

  it("refuses before the session is completed", async () => {
    draft();
    prismaMock.phaseSession.findUnique.mockResolvedValue(sessionRow());
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    prismaMock.exercise.findUnique.mockResolvedValue(null);
    await expect(submitFeedback(actor, sent)).rejects.toThrow(
      "Puoi inviare i riscontri solo a sessione conclusa",
    );
  });

  it("requires the opinion", async () => {
    draft();
    await expect(submitFeedback(actor, input)).rejects.toThrow(
      "Indica se andresti avanti con questa persona",
    );
  });

  it("requires the exercise outcome when the phase has a exercise", async () => {
    draft();
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    prismaMock.exercise.findUnique.mockResolvedValue({ id: "exercise-1" });
    await expect(submitFeedback(actor, sent)).rejects.toThrow(
      "Indica l'esito dell'esercizio",
    );
  });

  it("requires the exercise outcome when the session has an exercise attempt", async () => {
    draft();
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({ id: "ass-1" });
    prismaMock.exercise.findUnique.mockResolvedValue(null);
    await expect(submitFeedback(actor, sent)).rejects.toThrow(
      "Indica l'esito dell'esercizio",
    );
  });

  it("submits on a completed session without a exercise", async () => {
    draft();
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue(null);
    prismaMock.exercise.findUnique.mockResolvedValue(null);

    const result = await submitFeedback(actor, sent);

    expect(prismaMock.sessionFeedback.update).toHaveBeenCalledWith({
      where: { id: "fb-1" },
      data: {
        notes: "Riscontro",
        opinion: "yes",
        exerciseOutcome: null,
        practicalInfo: null,
        status: "submitted",
        submittedAt: expect.any(Date),
      },
    });
    expect(refreshPhaseStatus).toHaveBeenCalledWith(
      databaseOver(prismaMock),
      "ap-1",
    );
    expect(result.phaseStatus).toBe("awaiting_decision");
  });

  it("submits the exercise outcome when the phase has a exercise", async () => {
    draft();
    prismaMock.exerciseAttempt.findUnique.mockResolvedValue({ id: "ass-1" });
    prismaMock.exercise.findUnique.mockResolvedValue({ id: "exercise-1" });

    await submitFeedback(actor, { ...sent, exerciseOutcome: "partial" });

    expect(prismaMock.sessionFeedback.update).toHaveBeenCalledWith({
      where: { id: "fb-1" },
      data: expect.objectContaining({
        exerciseOutcome: "partial",
        status: "submitted",
      }),
    });
  });
});
