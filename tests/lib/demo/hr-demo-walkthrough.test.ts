/**
 * The HR POC demo guide (/demo) is organized into 4 independent chapters that
 * can be played in any order on the seeded scenario:
 * 1. Draft position setup (path, AI preparation, exercise, publish)
 * 2. Candidate intake & Sofia's triage
 * 3. Interviews & teamwork (Marta technical session by Marco, Diego waiting
 *    and independent feedback by Luca, Alice advance by Anna)
 * 4. Overview & Elisa's final hiring decision
 *
 * This test seeds the real demo scenario in the in-memory database and plays
 * each independent chapter through the real services to guarantee that every
 * persona sees on screen what the chapter tells them to expect.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";

vi.mock("@/lib/prisma", async () => ({
  default: (await import("../../mocks/memory-prisma")).memoryPrisma.client,
}));

import { turnLabel } from "@/components/people/person-label";
import { seedHrDemoIfMissing } from "@/lib/demo/hr-demo-scenario";
import {
  ALICE_APPLICATION_ID,
  DIEGO_APPLICATION_ID,
  ELISA_APPLICATION_ID,
  HR_DEMO_DRAFT_PHASE_TECH_ID,
  HR_DEMO_DRAFT_POSITION_ID,
  MARTA_APPLICATION_ID,
  SOFIA_APPLICATION_ID,
} from "@/lib/demo/scenario-info";
import { ALL_HR_DEMO_STEPS, HR_DEMO_CHAPTERS } from "@/lib/demo/walkthrough";
import {
  getActionCenterForUser,
  getApplicationDetail,
} from "@/lib/data/applications";
import { getAgendaSessions } from "@/lib/data/sessions";
import { recordFinalDecision } from "@/lib/services/application-decisions";
import { advanceApplicationPhase } from "@/lib/services/application-phases";
import { triageApplication } from "@/lib/services/applications";
import { savePhasePreparation } from "@/lib/services/phase-preparations";
import { addPositionPhase } from "@/lib/services/position-phases";
import { updatePositionStatus } from "@/lib/services/positions";
import { submitFeedback } from "@/lib/services/session-feedback";
import { completeSession, startSession } from "@/lib/services/sessions";
import { applicationTurn } from "@/lib/utils/application-turn";

const USERS = {
  anna: {
    id: "u-anna",
    name: "Anna Conti",
    email: "anna.conti@example.com",
    actor: "owner",
  },
  marco: {
    id: "u-marco",
    name: "Marco Rossi",
    email: "marco.rossi@example.com",
    actor: "interviewer",
  },
  giulia: {
    id: "u-giulia",
    name: "Giulia Bianchi",
    email: "giulia.bianchi@example.com",
    actor: "interviewer",
  },
  luca: {
    id: "u-luca",
    name: "Luca Ferri",
    email: "luca.ferri@example.com",
    actor: "interviewer",
  },
} as const;
type Persona = keyof typeof USERS;

const now = new Date("2026-12-12T09:00:00Z");
const actor = (who: Persona) => ({
  userId: USERS[who].id,
  role: "user" as const,
});
const db = () => memoryPrisma.snapshot();

const step = (id: string) => {
  const found = ALL_HR_DEMO_STEPS.find((s) => s.id === id);
  if (!found) throw new Error(`The guide has no step ${id}`);
  return found;
};

async function turnFor(applicationId: string, viewer: Persona) {
  const detail = await getApplicationDetail(applicationId);
  const turn = detail && applicationTurn(detail);
  return turn ? turnLabel(turn, USERS[viewer].id) : null;
}

async function sendFeedback(
  who: Persona,
  sessionId: string,
  extra: { exerciseOutcome?: "positive" } = {},
) {
  const tables = db();
  const feedback = tables.sessionFeedback!.find(
    (f) => f.sessionId === sessionId && f.interviewerId === USERS[who].id,
  )!;
  const items = tables
    .sessionFeedbackItem!.filter((i) => i.feedbackId === feedback.id)
    .map((i) => ({ id: i.id as string, checked: true }));
  expect(items.length).toBeGreaterThan(0);
  await submitFeedback(actor(who), {
    sessionId,
    items,
    notes: "Note della demo",
    opinion: "yes",
    ...extra,
  });
}

describe("HR POC demo chapters, played independently on the seeded scenario", () => {
  beforeAll(async () => {
    memoryPrisma.load({
      user: Object.values(USERS).map((u) => ({
        ...u,
        banned: false,
        emailVerified: true,
        role: "user",
      })),
      reason: [],
    });
    const seeded = await seedHrDemoIfMissing(memoryPrisma.client as never, {
      now,
    });
    expect(seeded.created).toBe(true);
  });

  it("exposes 4 independent chapters covering setup, intake, interviews and decision", () => {
    expect(HR_DEMO_CHAPTERS.map((c) => c.id)).toEqual([
      "setup",
      "intake",
      "interviews",
      "decision",
    ]);
  });

  it("Cap. 1 (setup): draft position starts with 1 prepared + 1 unprepared phase, Anna prepares and publishes it", async () => {
    step("setup-draft-path");
    step("setup-prepare-phase");
    step("setup-publish");

    const beforePhases = db().positionPhase!.filter(
      (p) => p.positionId === HR_DEMO_DRAFT_POSITION_ID,
    );
    expect(beforePhases).toHaveLength(2);
    const techPrepBefore = db().phasePreparation!.find(
      (p) => p.positionPhaseId === HR_DEMO_DRAFT_PHASE_TECH_ID,
    );
    expect(techPrepBefore).toBeUndefined();

    await addPositionPhase(actor("anna"), HR_DEMO_DRAFT_POSITION_ID, {
      name: "Incontro finale",
      type: "final",
    });

    await savePhasePreparation(actor("anna"), {
      positionPhaseId: HR_DEMO_DRAFT_PHASE_TECH_ID,
      version: 0,
      items: [
        {
          kind: "checklist",
          text: "Verificare architettura componenti React",
          origin: "manual",
        },
      ],
      interviewerIds: [USERS.marco.id],
    });

    const afterPhases = db().positionPhase!.filter(
      (p) => p.positionId === HR_DEMO_DRAFT_POSITION_ID,
    );
    expect(afterPhases).toHaveLength(3);
    const techPrepAfter = db().phasePreparation!.find(
      (p) => p.positionPhaseId === HR_DEMO_DRAFT_PHASE_TECH_ID,
    );
    expect(techPrepAfter).toBeDefined();

    await updatePositionStatus(
      actor("anna"),
      HR_DEMO_DRAFT_POSITION_ID,
      "open",
    );
    const published = db().position!.find(
      (p) => p.id === HR_DEMO_DRAFT_POSITION_ID,
    );
    expect(published?.status).toBe("open");
  });

  it("Cap. 2 (intake): Sofia waits in triage for Anna and moves into Conoscitivo", async () => {
    step("intake-triage-sofia");
    expect(await turnFor(SOFIA_APPLICATION_ID, "anna")).toBe(
      "Tocca a te · triage",
    );
    await triageApplication(actor("anna"), {
      applicationId: SOFIA_APPLICATION_ID,
      outcome: "in_selection",
    });
    expect(await turnFor(SOFIA_APPLICATION_ID, "anna")).toBe(
      "Tocca a te · pianificare la sessione",
    );
  });

  it("Cap. 3 (interviews): Marco conducts Marta's pre-scheduled technical session", async () => {
    step("interview-marco-tech");
    const center = await getActionCenterForUser(
      { id: USERS.marco.id, actor: "interviewer" },
      { now },
    );
    const martaRow = center.data.upcomingSessions.find(
      (s) => s.candidateName === "Marta Neri",
    );
    expect(martaRow).toBeDefined();

    const agenda = (await getAgendaSessions()).filter((s) =>
      s.interviewers.some((i) => i.userId === USERS.marco.id),
    );
    expect(agenda.map((s) => s.sessionId)).toContain(martaRow!.sessionId);

    await startSession(actor("marco"), { sessionId: martaRow!.sessionId });
    await completeSession(actor("marco"), { sessionId: martaRow!.sessionId });
    await sendFeedback("marco", martaRow!.sessionId, {
      exerciseOutcome: "positive",
    });

    expect(await turnFor(MARTA_APPLICATION_ID, "anna")).toBe(
      "Tocca a Luca Ferri · riscontro",
    );
  });

  it("Cap. 3 (interviews): Anna sees Diego waiting on Luca, and Luca submits independent feedback", async () => {
    step("interview-anna-blocked");
    step("interview-luca-independent");

    const annaBefore = await getActionCenterForUser(
      { id: USERS.anna.id, actor: "owner" },
      { now },
    );
    expect(annaBefore.data.waitingForFeedback).toContainEqual(
      expect.objectContaining({
        applicationId: DIEGO_APPLICATION_ID,
        candidateName: "Diego Costa",
        missingInterviewers: [{ id: USERS.luca.id, name: "Luca Ferri" }],
      }),
    );
    expect(await turnFor(DIEGO_APPLICATION_ID, "anna")).toBe(
      "Tocca a Luca Ferri · riscontro",
    );

    const lucaCenter = await getActionCenterForUser(
      { id: USERS.luca.id, actor: "interviewer" },
      { now },
    );
    const diegoFeedback = lucaCenter.data.feedbackToWrite.find(
      (f) => f.candidateName === "Diego Costa",
    );
    expect(diegoFeedback).toBeDefined();

    await sendFeedback("luca", diegoFeedback!.sessionId, {
      exerciseOutcome: "positive",
    });

    const annaAfter = await getActionCenterForUser(
      { id: USERS.anna.id, actor: "owner" },
      { now },
    );
    expect(
      annaAfter.data.waitingForFeedback?.map((row) => row.applicationId),
    ).not.toContain(DIEGO_APPLICATION_ID);
  });

  it("Cap. 3 (interviews): Anna advances Alice Serra to the client meeting", async () => {
    step("interview-anna-advance");
    expect(await turnFor(ALICE_APPLICATION_ID, "anna")).toBe(
      "Tocca a te · avanti o stop",
    );
    await advanceApplicationPhase(actor("anna"), {
      applicationPhaseId: `${ALICE_APPLICATION_ID}-1`,
    });
    expect(await turnFor(ALICE_APPLICATION_ID, "anna")).toBe(
      "Tocca a te · pianificare la sessione",
    );
  });

  it("Cap. 4 (decision): Anna sees Elisa in final decisions and records the hire", async () => {
    step("decision-overview");
    step("decision-final-hire");

    const center = await getActionCenterForUser(
      { id: USERS.anna.id, actor: "owner" },
      { now },
    );
    expect(center.data.finalDecisions.map((d) => d.candidateName)).toContain(
      "Elisa Fontana",
    );
    expect(await turnFor(ELISA_APPLICATION_ID, "anna")).toBe(
      "Tocca a te · decisione finale",
    );

    await recordFinalDecision(actor("anna"), {
      applicationId: ELISA_APPLICATION_ID,
      outcome: "hired",
      salary: 50000,
      contractType: "Tempo indeterminato",
    });
    expect((await getApplicationDetail(ELISA_APPLICATION_ID))?.stage).toBe(
      "hired",
    );
  });
});
