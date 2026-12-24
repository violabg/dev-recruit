/**
 * This oracle owns the final decision of an application: who records it,
 * when it is accepted, which outcome fits the position, and what it stores
 * and returns. It owns `recordFinalDecision` of
 * lib/services/application-decisions.ts, checked on the database after
 * every step.
 *
 * ```ts
 * recordFinalDecision(olga, { applicationId: "a1", outcome: "hired", salary: 42000, contractType: "Indeterminato", dailyRate: 300 })
 * // → { applicationId: "a1", candidateId: "c1", positionId: "pi", stage: "hired" }; salary and contract stored, no daily rate
 * recordFinalDecision(olga, { applicationId: "a2", outcome: "hired", … }) // → refused: a2's position is external
 * recordFinalDecision(ada, { applicationId: "a1", outcome: "rejected", reasonId: "r1" }) // → refused: only the responsible records
 * recordFinalDecision(olga, { applicationId: "a3", outcome: "hired", … }) // → refused: the last phase is not advanced
 * ```
 *
 * Which phase is the last? The last in the path's order, not the last
 * stored: pi's path stores "Finale" (order 2) before "HR" (order 1), pe's
 * the other way round, and a3 and a8 have their first phase advanced and
 * their last one still waiting.
 *
 * The laws, adopted by Paolo Bernardini (GitHub violabg), 2026-12-13, from
 * knowledge/domain_model.md ("Triage, advance/stop and final decision:
 * position's responsible only"; "Recorded once per application, by the
 * responsible, only after the last phase is advanced. The outcome must
 * match the engagement type; economic terms are stored for that outcome
 * only"; "only active reasons are accepted for new triage, stop or
 * rejection"; "A closed application never … reopens from the working
 * area") and permission decision 14 ("Only the responsible records").
 * Only the responsible: an admin, another responsible or an interviewer is
 * refused and nothing changes. Once, after the last phase: accepted only
 * while the application has no decision, is not closed, and the last phase
 * of its path is advanced; an application put back to triage by an admin
 * with every phase advanced is still decided. The outcome fits the
 * position: hired only on an internal position, engaged only on an external
 * one, rejected on either and only with an active reason. What a decision
 * stores: the outcome as decision and stage, the stage's change time, who
 * and when, the note (none when not given), the reason for rejected only,
 * salary and contract for hired only, daily rate and duration for engaged
 * only; the result names the application, candidate, position and stage.
 *
 * How the oracle knows. The model keeps each application's decision fields
 * as plain records and decides each command from the seeded paths. The
 * driver runs the real service on the in-memory database
 * (tests/mocks/memory-prisma.ts) with the clock set to a distinct minute
 * per step, and reads every application back after each step.
 *
 * Limits: the service takes the input as the action's schema leaves it,
 * but the histories also send terms the schema would not require (none, or
 * every term for any outcome), since the law is about what is stored.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/db", async () => ({
  db: (await import("../../mocks/memory-prisma")).memoryPrisma.db,
}));

import { recordFinalDecision } from "@/lib/services/application-decisions";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  'Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13, adopting knowledge/domain_model.md ("Recorded once per application, by the responsible, only after the last phase is advanced. The outcome must match the engagement type; economic terms are stored for that outcome only"; "only active reasons are accepted"; a closed application never reopens from the working area) and permission decision 14 ("Only the responsible records"); an application put back to triage by an admin with every phase advanced may be decided.';

const NOT_FOUND = "Candidatura non trovata";
const NOT_OWNER = "Solo il responsabile della posizione può decidere";
const DECIDED = "Decisione già registrata: correggila dall'area admin";
const CLOSED = "La candidatura è già chiusa";
const NOT_DONE = "La candidatura non ha concluso tutte le fasi";
const BAD_OUTCOME = "Esito non valido per il tipo di ingaggio";
const BAD_REASON = "Motivo non valido";

// ---------------------------------------------------------------- histories

/** olga is responsible of both positions, piero of none of these, ada an admin, ivo an interviewer */
const ACTORS = ["olga", "piero", "ada", "ivo"] as const;
const POSITIONS = {
  pi: { engagementType: "internal", path: [{ id: "pi-last", order: 2 }, { id: "pi-first", order: 1 }] },
  pe: { engagementType: "external", path: [{ id: "pe-first", order: 1 }, { id: "pe-last", order: 2 }] },
} as const;
type PositionId = keyof typeof POSITIONS;
const BOTH = (p: PositionId) => ({ [`${p}-first`]: "advanced", [`${p}-last`]: "advanced" });
const APPS: Record<string, { positionId: PositionId; stage: string; phases: Record<string, string> }> = {
  a1: { positionId: "pi", stage: "in_phases", phases: BOTH("pi") },
  a2: { positionId: "pe", stage: "in_phases", phases: BOTH("pe") },
  a3: { positionId: "pi", stage: "in_phases", phases: { "pi-first": "advanced", "pi-last": "awaiting_decision" } },
  // The last phase not reached yet
  a4: { positionId: "pi", stage: "in_phases", phases: { "pi-first": "advanced" } },
  // Put back to triage by an admin after every phase was advanced
  a5: { positionId: "pi", stage: "triage", phases: BOTH("pi") },
  // Closed by an admin by its stage alone
  a6: { positionId: "pe", stage: "rejected", phases: BOTH("pe") },
  a7: { positionId: "pe", stage: "in_phases", phases: BOTH("pe") },
  a8: { positionId: "pe", stage: "in_phases", phases: { "pe-first": "advanced", "pe-last": "awaiting_decision" } },
};
const APP_IDS = [...Object.keys(APPS), "missing"];
const OUTCOMES = ["hired", "engaged", "rejected"] as const;
const REASONS = ["r1", "r2", undefined] as const;
const ACTIVE_REASONS = new Set(["r1"]);
const NOTES = [undefined, "Inizio a gennaio"] as const;
/** Economic terms sent: none, every term, or every term at zero */
const TERMS = [{}, { salary: 42000, contractType: "Indeterminato", dailyRate: 300, durationMonths: 6 }, { salary: 0, contractType: "Stage", dailyRate: 0, durationMonths: 1 }] as const;
type Terms = { salary?: number; contractType?: string; dailyRate?: number; durationMonths?: number };

type Step = { app: number; actor: number; outcome: number; reason: number; note: number; terms: number };
type History = { steps: Step[] };
type Command = { app: string; actor: string; outcome: (typeof OUTCOMES)[number]; reason: string | undefined; note: string | undefined; terms: Terms };
type Plan = { history: History; commands: Command[] };

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((step) => ({
    app: APP_IDS[step.app]!,
    actor: ACTORS[step.actor]!,
    outcome: OUTCOMES[step.outcome]!,
    reason: REASONS[step.reason],
    note: NOTES[step.note],
    terms: TERMS[step.terms]!,
  })),
});

const d = (app: string, outcome: (typeof OUTCOMES)[number], options: { actor?: string; reason?: number; note?: number; terms?: number } = {}): Step => ({
  app: APP_IDS.indexOf(app),
  actor: ACTORS.indexOf((options.actor ?? "olga") as (typeof ACTORS)[number]),
  outcome: OUTCOMES.indexOf(outcome),
  reason: options.reason ?? 0,
  note: options.note ?? 1,
  terms: options.terms ?? 1,
});

const constructed = [
  {
    name: "each outcome recorded with every term sent",
    enters: ["hired", "engaged", "rejected", "decided from triage", "terms of other outcomes dropped", "no note", "terms at zero", "second decision refused"],
    build: (): History => ({ steps: [d("a1", "hired"), d("a2", "engaged", { note: 0 }), d("a7", "rejected", { terms: 2 }), d("a5", "hired", { terms: 2 }), d("a1", "rejected")] }),
  },
  {
    name: "decisions refused",
    enters: ["refused: not the responsible", "refused: admin", "refused: last phase waiting", "refused: last phase not reached", "refused: closed", "refused: outcome for the other engagement", "refused: inactive reason", "refused: no reason", "refused: unknown application"],
    build: (): History => ({
      steps: [
        d("a1", "hired", { actor: "ada" }), d("a1", "hired", { actor: "piero" }), d("a2", "engaged", { actor: "ivo" }),
        d("a3", "hired"), d("a8", "engaged"), d("a4", "hired"), d("a6", "engaged"), d("a1", "engaged"), d("a2", "hired"),
        d("a7", "rejected", { reason: 1 }), d("a7", "rejected", { reason: 2 }), d("missing", "hired"),
      ],
    }),
  },
];

const histories = {
  arbitrary: fc.record({
    steps: fc.array(
      fc.record({
        app: fc.nat(APP_IDS.length - 1),
        actor: fc.nat(ACTORS.length - 1),
        outcome: fc.nat(OUTCOMES.length - 1),
        reason: fc.nat(REASONS.length - 1),
        note: fc.nat(NOTES.length - 1),
        terms: fc.nat(TERMS.length - 1),
      }),
      { minLength: 1, maxLength: 12 },
    ),
  }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 60,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

type AppRecord = {
  stage: string;
  stageChangedAt: number | null;
  decision: string | null;
  decidedBy: string | null;
  decidedAt: number | null;
  decisionNote: string | null;
  decisionReasonId: string | null;
  decisionSalary: number | null;
  decisionContractType: string | null;
  decisionDailyRate: number | null;
  decisionDurationMonths: number | null;
};
type Result = { applicationId: string; candidateId: string; positionId: string; stage: string };
type Outcome = { accepted: boolean; errors?: string[]; result?: Result };
type Expected = { steps: Array<{ outcome: Outcome; apps: Record<string, AppRecord> }>; states: string[] };

const CLOSED_STAGES = ["hired", "engaged", "rejected"];
const candidateOf = (app: string) => `c-${app}`;
const undecided = (stage: string): AppRecord => ({
  stage,
  stageChangedAt: null,
  decision: null,
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
  decisionReasonId: null,
  decisionSalary: null,
  decisionContractType: null,
  decisionDailyRate: null,
  decisionDurationMonths: null,
});

function model(plan: Plan): Expected {
  const apps = Object.fromEntries(Object.entries(APPS).map(([id, a]) => [id, undecided(a.stage)]));
  const states = new Set<string>();
  const steps: Expected["steps"] = [];
  for (const [i, c] of plan.commands.entries()) {
    const seed = APPS[c.app];
    const app = apps[c.app];
    if (!seed || !app) {
      states.add("refused: unknown application");
      steps.push({ outcome: { accepted: false, errors: [NOT_FOUND] }, apps: structuredClone(apps) });
      continue;
    }
    const position = POSITIONS[seed.positionId];
    const last = [...position.path].sort((a, b) => b.order - a.order)[0]!.id;
    const errors: string[] = [];
    const refuse = (message: string, state: string) => [errors.push(message), states.add(state)];
    if (c.actor !== "olga") refuse(NOT_OWNER, c.actor === "ada" ? "refused: admin" : "refused: not the responsible");
    if (app.decision !== null) refuse(DECIDED, "second decision refused");
    else if (CLOSED_STAGES.includes(app.stage)) refuse(CLOSED, "refused: closed");
    if (seed.phases[last] !== "advanced") refuse(NOT_DONE, seed.phases[last] ? "refused: last phase waiting" : "refused: last phase not reached");
    if ((c.outcome === "hired" && position.engagementType !== "internal") || (c.outcome === "engaged" && position.engagementType !== "external"))
      refuse(BAD_OUTCOME, "refused: outcome for the other engagement");
    if (c.outcome === "rejected" && !ACTIVE_REASONS.has(c.reason ?? "")) refuse(BAD_REASON, c.reason ? "refused: inactive reason" : "refused: no reason");
    if (errors.length > 0) {
      steps.push({ outcome: { accepted: false, errors }, apps: structuredClone(apps) });
      continue;
    }
    if (app.stage === "triage") states.add("decided from triage");
    if (c.note === undefined) states.add("no note");
    if (c.terms.salary === 0) states.add("terms at zero");
    if (c.terms.salary !== undefined && c.outcome !== "hired") states.add("terms of other outcomes dropped");
    states.add(c.outcome);
    const hired = c.outcome === "hired";
    const engaged = c.outcome === "engaged";
    Object.assign(app, {
      stage: c.outcome,
      stageChangedAt: i,
      decision: c.outcome,
      decidedBy: c.actor,
      decidedAt: i,
      decisionNote: c.note ?? null,
      decisionReasonId: c.outcome === "rejected" ? c.reason! : null,
      decisionSalary: hired ? (c.terms.salary ?? null) : null,
      decisionContractType: hired ? (c.terms.contractType ?? null) : null,
      decisionDailyRate: engaged ? (c.terms.dailyRate ?? null) : null,
      decisionDurationMonths: engaged ? (c.terms.durationMonths ?? null) : null,
    });
    steps.push({ outcome: { accepted: true, result: { applicationId: c.app, candidateId: candidateOf(c.app), positionId: seed.positionId, stage: c.outcome } }, apps: structuredClone(apps) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const BASE = Date.UTC(2027, 0, 1);
const MINUTE = 60_000;
const stepOf = (value: unknown): number | string | null => {
  if (value === null || value === undefined) return null;
  const index = ((value as Date).getTime() - BASE) / MINUTE - 1;
  return index === -1 ? null : Number.isInteger(index) && index >= 0 ? index : `stray ${String(value)}`;
};

function seed() {
  memoryPrisma.load({
    user: [
      ...["olga", "piero", "ivo"].map((id) => ({ id, name: id, actor: "user", banned: false, emailVerified: true })),
      { id: "ada", name: "Ada", actor: "admin", banned: false, emailVerified: true },
    ],
    candidate: Object.keys(APPS).map((id) => ({ id: candidateOf(id), firstName: id, lastName: "Neri" })),
    reason: [
      { id: "r1", label: "Non adatto", isActive: true },
      { id: "r2", label: "Ritirato", isActive: false },
    ],
    position: (Object.keys(POSITIONS) as PositionId[]).map((id) => ({ id, title: "Dev", ownerId: "olga", engagementType: POSITIONS[id].engagementType, status: "open" })),
    positionPhase: (Object.keys(POSITIONS) as PositionId[]).flatMap((id) => POSITIONS[id].path.map((p) => ({ id: p.id, positionId: id, name: p.id, type: "technical", order: p.order }))),
    application: Object.entries(APPS).map(([id, a]) => ({ id, candidateId: candidateOf(id), positionId: a.positionId, ...undecided(a.stage), createdAt: new Date(), stageChangedAt: new Date(), decidedAt: null })),
    applicationPhase: Object.entries(APPS).flatMap(([id, a]) => Object.entries(a.phases).map(([positionPhaseId, status]) => ({ id: `${id} @ ${positionPhaseId}`, applicationId: id, positionPhaseId, status }))),
  });
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; result?: unknown; apps: Record<string, AppRecord> };

function readApps(): Record<string, AppRecord> {
  return Object.fromEntries(
    (memoryPrisma.snapshot().application ?? []).map((a) => [
      a.id as string,
      {
        stage: a.stage as string,
        stageChangedAt: stepOf(a.stageChangedAt) as number | null,
        decision: (a.decision as string | null) ?? null,
        decidedBy: (a.decidedBy as string | null) ?? null,
        decidedAt: stepOf(a.decidedAt) as number | null,
        decisionNote: (a.decisionNote as string | null | undefined) ?? null,
        decisionReasonId: (a.decisionReasonId as string | null | undefined) ?? null,
        decisionSalary: (a.decisionSalary as number | null | undefined) ?? null,
        decisionContractType: (a.decisionContractType as string | null | undefined) ?? null,
        decisionDailyRate: (a.decisionDailyRate as number | null | undefined) ?? null,
        decisionDurationMonths: (a.decisionDurationMonths as number | null | undefined) ?? null,
      },
    ]),
  );
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed();
    for (const [i, c] of plan.commands.entries()) {
      vi.setSystemTime(BASE + (i + 1) * MINUTE);
      const input = {
        applicationId: c.app,
        outcome: c.outcome,
        ...(c.reason === undefined ? {} : { reasonId: c.reason }),
        ...(c.note === undefined ? {} : { note: c.note }),
        ...c.terms,
      };
      let outcome: Omit<StepObserved, "apps">;
      try {
        outcome = { accepted: true, result: await recordFinalDecision({ userId: c.actor, role: c.actor === "ada" ? "admin" : "user" }, input) };
      } catch (error) {
        outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
      }
      observe(`step ${i}`, { ...outcome, apps: readApps() });
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

/** Acceptance and its reason, every application after the step, and (for the records law) the result */
function checkOf(law: string, records: boolean) {
  return (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const o of trace) {
      const seen = o.value as StepObserved;
      const want = expected.steps[Number(o.checkpoint.slice(5))]!;
      if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, law);
      const verdict =
        differs(`${o.checkpoint} accepted`, law, seen.accepted, want.outcome.accepted) ??
        (!want.outcome.accepted && !want.outcome.errors!.includes(seen.error!) ? violation(`${o.checkpoint} error`, `${seen.error} is none of ${want.outcome.errors!.join(" | ")}`, law) : undefined) ??
        (records && want.outcome.accepted ? differs(`${o.checkpoint} result`, law, seen.result, want.outcome.result) : undefined) ??
        differs(`${o.checkpoint} applications`, law, seen.apps, want.apps);
      if (verdict) return verdict;
    }
    return pass;
  };
}

const LAWS = {
  who: "only the responsible records",
  once: "once, after the last phase",
  outcome: "the outcome fits the position",
  records: "what a decision stores",
};

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => void) =>
  trace.map((o) => {
    if (o.checkpoint !== `step ${index}`) return o;
    const value = structuredClone(o.value) as StepObserved;
    edit(value);
    return { ...o, value };
  });
const accept = (seen: StepObserved) => void Object.assign(seen, { accepted: true, error: undefined });

const common = {
  histories,
  resolve,
  model,
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("the final decision", () => {
  oracleProperty({
    owns: ["lib/services/application-decisions.ts#recordFinalDecision"],
    id: "final-decisions/who",
    ...common,
    law: {
      statement: "For every final decision, only the responsible of the application's position records it; an admin, another responsible or an interviewer is refused and nothing changes.",
      authority: AUTHORITY,
      limits: "Four actors: the positions' responsible, another user, an admin and an interviewer.",
    },
    check: checkOf(LAWS.who, false),
    calibrations: [{ name: "the admin records", law: LAWS.who, history: { constructed: "decisions refused" }, corrupt: (trace) => editStep(trace, 0, accept) }],
  });

  oracleProperty({
    owns: ["lib/services/application-decisions.ts#recordFinalDecision"],
    id: "final-decisions/once",
    ...common,
    law: {
      statement:
        "For every final decision: accepted only while the application has no decision, is not closed, and the last phase of its path by order is advanced; an application put back to triage by an admin with every phase advanced is still decided; refused, nothing changes.",
      authority: AUTHORITY,
      limits: "Two paths of two phases, stored in opposite orders.",
    },
    check: checkOf(LAWS.once, false),
    calibrations: [{ name: "decided with the last phase waiting", law: LAWS.once, history: { constructed: "decisions refused" }, corrupt: (trace) => editStep(trace, 3, accept) }],
  });

  oracleProperty({
    owns: [
      "lib/services/application-decisions.ts#recordFinalDecision",
      "lib/services/reasons.ts#requireActiveReason",
    ],
    id: "final-decisions/outcome",
    ...common,
    law: {
      statement: "For every final decision: hired is accepted only on an internal position, engaged only on an external one, rejected on either and only with an active reason.",
      authority: AUTHORITY,
      limits: "One internal and one external position.",
    },
    check: checkOf(LAWS.outcome, false),
    calibrations: [{ name: "engaged on an internal position", law: LAWS.outcome, history: { constructed: "decisions refused" }, corrupt: (trace) => editStep(trace, 7, accept) }],
  });

  oracleProperty({
    owns: ["lib/services/application-decisions.ts#recordFinalDecision"],
    id: "final-decisions/records",
    ...common,
    law: {
      statement:
        "For every accepted final decision, the application stores the outcome as decision and stage, the stage's change time, who recorded it and when, the note (none when not given), the reason for rejected only, salary and contract for hired only, daily rate and duration for engaged only; the result names the application, candidate, position and stage.",
      authority: AUTHORITY,
      limits: "Terms are sent as none, all four, or all four at zero, for every outcome.",
    },
    check: checkOf(LAWS.records, true),
    calibrations: [
      {
        name: "a salary stored for an engagement",
        law: LAWS.records,
        history: { constructed: "each outcome recorded with every term sent" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void (seen.apps.a2!.decisionSalary = 42000)),
      },
      {
        name: "a zero salary stored as none",
        law: LAWS.records,
        history: { constructed: "each outcome recorded with every term sent" },
        corrupt: (trace) => editStep(trace, 3, (seen) => void (seen.apps.a5!.decisionSalary = null)),
      },
    ],
  });
});

describe("reads of final-decisions", () => {
  oracleProperty({
    owns: ["lib/services/application-decisions.ts#recordFinalDecision"],
    ...projectedReads({ id: "final-decisions/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
