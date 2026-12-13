/**
 * The HR demo guide (/demo) follows Sofia Riva from triage to the final
 * decision. This test seeds the real demo scenario in the in-memory database,
 * then plays every card of the guide through the real services and checks
 * that each persona finds on screen what the card tells them to look for.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";

vi.mock("@/lib/prisma", async () => ({
  default: (await import("../../mocks/memory-prisma")).memoryPrisma.client,
}));

import { turnLabel } from "@/components/people/person-label";
import { seedHrDemoIfMissing } from "@/lib/demo/hr-demo-scenario";
import { ALL_HR_DEMO_STEPS } from "@/lib/demo/walkthrough";
import {
  getActionCenterForUser,
  getApplicationDetail,
} from "@/lib/data/applications";
import { getAgendaSessions } from "@/lib/data/sessions";
import { advanceApplicationPhase } from "@/lib/services/application-phases";
import { recordFinalDecision } from "@/lib/services/application-decisions";
import { triageApplication } from "@/lib/services/applications";
import { submitFeedback } from "@/lib/services/session-feedback";
import {
  completeSession,
  scheduleSession,
  startSession,
} from "@/lib/services/sessions";
import { applicationTurn } from "@/lib/utils/application-turn";

const SOFIA = "hr-demo-app-sofia";
const USERS = {
  anna: { id: "u-anna", name: "Anna Conti", email: "anna.conti@example.com", actor: "owner" },
  marco: { id: "u-marco", name: "Marco Rossi", email: "marco.rossi@example.com", actor: "interviewer" },
  giulia: { id: "u-giulia", name: "Giulia Bianchi", email: "giulia.bianchi@example.com", actor: "interviewer" },
  luca: { id: "u-luca", name: "Luca Ferri", email: "luca.ferri@example.com", actor: "interviewer" },
} as const;
type Persona = keyof typeof USERS;

const now = new Date("2026-12-12T09:00:00Z");
/** Sessions scheduled days ahead still appear in Le mie azioni */
/** Each phase's interview a day after the previous one: an application's interviews never overlap */
let booked = 4;
const nextDay = () => new Date(now.getTime() + (booked += 1) * 86_400_000).toISOString();
const actor = (who: Persona) => ({ userId: USERS[who].id, role: "user" as const });

const db = () => memoryPrisma.snapshot();
const step = (id: string) => {
  const found = ALL_HR_DEMO_STEPS.find((s) => s.id === id);
  if (!found) throw new Error(`The guide has no card ${id}`);
  return found;
};

async function turnFor(viewer: Persona) {
  const detail = await getApplicationDetail(SOFIA);
  const turn = detail && applicationTurn(detail);
  return turn ? turnLabel(turn, USERS[viewer].id) : null;
}

/** Sofia's current application phase and its position phase name */
function currentPhase() {
  const tables = db();
  const orderOf = (id: unknown) =>
    tables.positionPhase!.find((p) => p.id === id)!.order as number;
  const phase = tables
    .applicationPhase!.filter((p) => p.applicationId === SOFIA)
    .sort((a, b) => orderOf(a.positionPhaseId) - orderOf(b.positionPhaseId))
    .find((p) => p.status !== "advanced")!;
  const name = tables.positionPhase!.find((p) => p.id === phase.positionPhaseId)!
    .name as string;
  return { id: phase.id as string, positionPhaseId: phase.positionPhaseId as string, name };
}

/** The interviewers the phase preparation proposes in the schedule form */
function proposedInterviewers(positionPhaseId: string) {
  const tables = db();
  const preparation = tables.phasePreparation!.find(
    (p) => p.positionPhaseId === positionPhaseId,
  )!;
  return tables
    .phasePreparationInterviewer!.filter((i) => i.preparationId === preparation.id)
    .map((i) => i.userId as string);
}

async function schedule(expectedPhase: string, expectedPanel: Persona[]) {
  const phase = currentPhase();
  expect(phase.name).toBe(expectedPhase);
  const panel = proposedInterviewers(phase.positionPhaseId);
  expect(panel.sort()).toEqual(expectedPanel.map((p) => USERS[p].id).sort());
  const { sessionId } = await scheduleSession(actor("anna"), {
    applicationPhaseId: phase.id,
    scheduledAt: nextDay(),
    durationMinutes: 60,
    interviewerIds: panel,
  });
  return sessionId;
}

/** "Le mie azioni" and the Agenda of an interviewer both list Sofia's session */
async function interviewerSeesSession(who: Persona, sessionId: string) {
  const center = await getActionCenterForUser(
    { id: USERS[who].id, actor: "interviewer" },
    { now },
  );
  expect(
    center.data.upcomingSessions.map((s) => [s.sessionId, s.candidateName]),
  ).toContainEqual([sessionId, "Sofia Riva"]);
  const agenda = (await getAgendaSessions()).filter((s) =>
    s.interviewers.some((i) => i.userId === USERS[who].id),
  );
  expect(agenda.map((s) => s.sessionId)).toContain(sessionId);
}

async function sendFeedback(
  who: Persona,
  sessionId: string,
  extra: { exerciseOutcome?: "positive"; practicalInfo?: object } = {},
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
    ...extra,
  });
}

async function conduct(who: Persona, sessionId: string, extra = {}) {
  await interviewerSeesSession(who, sessionId);
  await startSession(actor(who), { sessionId });
  await completeSession(actor(who), { sessionId });
  await sendFeedback(who, sessionId, extra);
}

async function advance(expectedPhase: string) {
  expect(await turnFor("anna")).toBe("Tocca a te · avanti o stop");
  const phase = currentPhase();
  expect(phase.name).toBe(expectedPhase);
  await advanceApplicationPhase(actor("anna"), { applicationPhaseId: phase.id });
}

describe("HR demo guide, played on the seeded scenario", () => {
  beforeAll(async () => {
    memoryPrisma.load({
      user: Object.values(USERS).map((u) => ({ ...u, banned: false, emailVerified: true, role: "user" })),
      reason: [],
    });
    const seeded = await seedHrDemoIfMissing(memoryPrisma.client as never, { now });
    expect(seeded.created).toBe(true);
  });

  let session = "";

  it("anna-action-center: Sofia and Elisa wait in Anna's queues", async () => {
    step("anna-action-center");
    const center = await getActionCenterForUser(
      { id: USERS.anna.id, actor: "owner" },
      { now },
    );
    expect(center.data.triage.map((t) => t.applicationId)).toContain(SOFIA);
    expect(center.data.finalDecisions.map((d) => d.candidateName)).toContain(
      "Elisa Fontana",
    );
  });

  it("sofia-triage: Sofia waits in triage for Anna", async () => {
    step("sofia-triage");
    expect(await turnFor("anna")).toBe("Tocca a te · triage");
    await triageApplication(actor("anna"), { applicationId: SOFIA, outcome: "in_selection" });
    expect(await turnFor("anna")).toBe("Tocca a te · pianificare la sessione");
  });

  it("sofia-schedule-screening: the Conoscitivo proposes Giulia", async () => {
    step("sofia-schedule-screening");
    session = await schedule("Conoscitivo", ["giulia"]);
  });

  it("sofia-screening-session: Giulia finds and conducts it", async () => {
    step("sofia-screening-session");
    await conduct("giulia", session, {
      practicalInfo: {
        expectedCompensation: 50000,
        noticePeriod: "30 giorni",
        workMode: "hybrid",
        location: "Milano",
      },
    });
  });

  it("sofia-advance-screening: Anna advances and the Prova tecnica proposes Marco and Luca", async () => {
    step("sofia-advance-screening");
    await advance("Conoscitivo");
    session = await schedule("Prova tecnica", ["marco", "luca"]);
  });

  it("sofia-technical-session: Marco finds and conducts it", async () => {
    step("sofia-technical-session");
    await conduct("marco", session, { exerciseOutcome: "positive" });
  });

  it("sofia-blocked: Anna sees Sofia in waitingForFeedback and reads that Luca's feedback is missing", async () => {
    step("sofia-blocked");
    expect(step("sofia-blocked").actions.join(" ")).toContain(
      "«Tocca a Luca Ferri · riscontro»",
    );
    const center = await getActionCenterForUser(
      { id: USERS.anna.id, actor: "owner" },
      { now },
    );
    expect(center.data.waitingForFeedback).toContainEqual(
      expect.objectContaining({
        applicationId: SOFIA,
        candidateName: "Sofia Riva",
        missingInterviewers: [{ id: USERS.luca.id, name: "Luca Ferri" }],
      }),
    );
    expect(await turnFor("anna")).toBe("Tocca a Luca Ferri · riscontro");
  });

  it("sofia-luca-feedback: Luca has it under Riscontri da scrivere and submitting clears Anna's waiting queue", async () => {
    step("sofia-luca-feedback");
    const center = await getActionCenterForUser(
      { id: USERS.luca.id, actor: "interviewer" },
      { now },
    );
    expect(center.data.feedbackToWrite.map((f) => [f.sessionId, f.candidateName])).toContainEqual([
      session,
      "Sofia Riva",
    ]);
    await sendFeedback("luca", session, { exerciseOutcome: "positive" });

    const annaAfter = await getActionCenterForUser(
      { id: USERS.anna.id, actor: "owner" },
      { now },
    );
    expect(
      annaAfter.data.waitingForFeedback?.map((row) => row.applicationId),
    ).not.toContain(SOFIA);
  });

  it("sofia-advance-technical: Anna advances and the client meeting proposes Giulia", async () => {
    step("sofia-advance-technical");
    await advance("Prova tecnica");
    session = await schedule("Incontro con il cliente", ["giulia"]);
  });

  it("sofia-client-session: Giulia finds and conducts it", async () => {
    step("sofia-client-session");
    await conduct("giulia", session);
  });

  it("sofia-final-decision: Anna advances and records the hiring", async () => {
    step("sofia-final-decision");
    await advance("Incontro con il cliente");
    expect(await turnFor("anna")).toBe("Tocca a te · decisione finale");
    await recordFinalDecision(actor("anna"), {
      applicationId: SOFIA,
      outcome: "hired",
      salary: 50000,
      contractType: "Tempo indeterminato",
    });
    expect((await getApplicationDetail(SOFIA))?.stage).toBe("hired");
  });
});
