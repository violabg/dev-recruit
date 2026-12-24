/**
 * This oracle owns triage: who may triage an application and what a triage
 * stores and returns. It owns `triageApplication` of
 * lib/services/applications.ts, checked on the database after every step.
 *
 * ```ts
 * triageApplication(olga, { applicationId: "a1", outcome: "in_selection", note: "Profilo interessante" })
 * // → { applicationId: "a1", candidateId: "c1", positionId: "pos1", stage: "in_phases", applicationPhaseId } in the path's first phase; triaged by olga, now, with the note
 * triageApplication(olga, { applicationId: "a2", outcome: "rejected", reasonId: "r1" }) // → stage rejected, reason r1, no note
 * triageApplication(ada, { applicationId: "a1", outcome: "in_selection" }) // → refused: ada is an admin, not pos1's responsible
 * triageApplication(olga, { applicationId: "a3", outcome: "rejected", reasonId: "r2" }) // → refused: r2 is no longer active
 * ```
 *
 * Which phase is the first? The one first in the path's order, not the one
 * created first: pos1's phases were stored as "Tecnico" (order 2), then
 * "Colloquio HR" (order 1), so "in selezione" enters "Colloquio HR".
 *
 * The laws, from knowledge/domain_model.md ("only the responsible of the
 * position triages, gives advance/stop and records the final decision";
 * "An application starts at triage. The responsible chooses in selezione
 * (enters the first phase) or scartato (closed with a reason)"; "only
 * active reasons are accepted for new triage"), adopted as laws by Paolo
 * Bernardini (GitHub violabg), 2026-12-13. Only the responsible: for every
 * triage, only the responsible of the application's position may triage it;
 * an admin, another responsible or an interviewer is refused and nothing
 * changes. Triage records: a triage is accepted only for an application in
 * triage; "in selezione" enters the first phase of the path, refused when
 * the path is empty; "scartato" needs an active reason; either stores who
 * triaged, when, and the note (none when not given), and "scartato" its
 * reason; the stage change stamps its time; the result names the
 * application, candidate and position, the new stage and the phase entered.
 *
 * How the oracle knows. The model keeps each application's stage, triage
 * fields and phases as plain records. The driver runs the real service on
 * the in-memory database (tests/mocks/memory-prisma.ts) with the clock set
 * to a distinct minute per step, and reads every application back after
 * each step; a stored time is reported as the step whose minute it is.
 *
 * Limits: the reason and note are taken as the action's schema leaves them;
 * the cache invalidation of the action is not driven.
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

import { triageApplication } from "@/lib/services/applications";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  'knowledge/domain_model.md: "only the responsible of the position triages"; "The responsible chooses in selezione (enters the first phase) or scartato (closed with a reason)"; "only active reasons are accepted for new triage". Adopted as laws by Paolo Bernardini (GitHub violabg), 2026-12-13, with: every stage change stamps its time; the result names the refs, the new stage and the phase entered.';

const NOT_FOUND = "Candidatura non trovata";
const NOT_OWNER = "Solo il responsabile della posizione può decidere";
const NOT_TRIAGE = "La candidatura non è in triage";
const NO_PHASES = "La posizione non ha fasi: aggiungine una";
const BAD_REASON = "Motivo non valido";

// ---------------------------------------------------------------- histories

/** ada is an admin, piero the responsible of pos2, ivo an interviewer */
const ACTORS = ["olga", "piero", "ada", "ivo"] as const;
const OWNERS: Record<string, string> = { pos1: "olga", pos2: "piero" };
const APPS = {
  a1: { candidateId: "c1", positionId: "pos1", stage: "triage", phases: [] as string[] },
  a2: { candidateId: "c2", positionId: "pos1", stage: "triage", phases: [] as string[] },
  // Put back to triage by an admin after it had entered the first phase
  a3: { candidateId: "c3", positionId: "pos1", stage: "triage", phases: ["pp-hr"] },
  // pos2's path is empty
  a4: { candidateId: "c1", positionId: "pos2", stage: "triage", phases: [] as string[] },
  a5: { candidateId: "c4", positionId: "pos1", stage: "in_phases", phases: ["pp-hr"] },
};
type AppId = keyof typeof APPS;
const APP_IDS = [...(Object.keys(APPS) as AppId[]), "missing"] as const;
/** pos1's path, in the order the rows were stored */
const PATH = [
  { id: "pp-tech", name: "Tecnico", order: 2 },
  { id: "pp-hr", name: "Colloquio HR", order: 1 },
  { id: "pp-final", name: "Finale", order: 3 },
];
const REASONS = ["r1", "r2", "missing"] as const;
const ACTIVE_REASONS = new Set(["r1"]);
const NOTES = [undefined, "Profilo interessante"] as const;
const OUTCOMES = ["in_selection", "rejected"] as const;

type Step = { app: number; actor: number; outcome: number; reason: number; note: number };
type History = { steps: Step[] };
type Command = { app: (typeof APP_IDS)[number]; actor: string; outcome: (typeof OUTCOMES)[number]; reason: string; note: string | undefined };
type Plan = { history: History; commands: Command[] };

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((step) => ({
    app: APP_IDS[step.app]!,
    actor: ACTORS[step.actor]!,
    outcome: OUTCOMES[step.outcome]!,
    reason: REASONS[step.reason]!,
    note: NOTES[step.note],
  })),
});

const t = (app: (typeof APP_IDS)[number], options: { actor?: string; outcome?: (typeof OUTCOMES)[number]; reason?: string; note?: number } = {}): Step => ({
  app: APP_IDS.indexOf(app),
  actor: ACTORS.indexOf((options.actor ?? "olga") as (typeof ACTORS)[number]),
  outcome: OUTCOMES.indexOf(options.outcome ?? "in_selection"),
  reason: REASONS.indexOf((options.reason ?? "r1") as (typeof REASONS)[number]),
  note: options.note ?? 1,
});

const constructed = [
  {
    name: "triaged by the responsible",
    enters: ["entered the first phase", "discarded", "note given", "no note", "phase already reached reused", "responsible of the other position"],
    build: (): History => ({ steps: [t("a1"), t("a2", { outcome: "rejected", note: 0 }), t("a3", { note: 0 }), t("a4", { actor: "piero", outcome: "rejected" })] }),
  },
  {
    name: "triage refused",
    enters: ["refused: not the responsible", "refused: admin", "refused: not in triage", "refused: empty path", "refused: inactive reason", "refused: unknown reason", "refused: unknown application"],
    build: (): History => ({
      steps: [
        t("a1", { actor: "ada" }), t("a1", { actor: "piero" }), t("a2", { actor: "ivo", outcome: "rejected" }), t("a5"), t("a4", { actor: "piero" }),
        t("a2", { outcome: "rejected", reason: "r2" }), t("a2", { outcome: "rejected", reason: "missing" }), t("missing"), t("a1"), t("a1"),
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
      }),
      { minLength: 1, maxLength: 10 },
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
  triagedAt: number | null;
  triagedBy: string | null;
  triageNote: string | null;
  triageReasonId: string | null;
  /** The path phases the application has entered, each pending until a session */
  phases: string[];
};
type Result = { applicationId: string; candidateId: string; positionId: string; stage: string; applicationPhaseId: string | null };
type Outcome = { accepted: boolean; errors?: string[]; result?: Result };
type Expected = { steps: Array<{ outcome: Outcome; apps: Record<string, AppRecord> }>; states: string[] };

/** The first phase of a path is the lowest order */
const firstPhase = (positionId: string) => (positionId === "pos1" ? [...PATH].sort((a, b) => a.order - b.order)[0]!.id : null);

function model(plan: Plan): Expected {
  const apps: Record<string, AppRecord> = Object.fromEntries(
    (Object.keys(APPS) as AppId[]).map((id) => [id, { stage: APPS[id].stage, stageChangedAt: null, triagedAt: null, triagedBy: null, triageNote: null, triageReasonId: null, phases: [...APPS[id].phases] }]),
  );
  const states = new Set<string>();
  const steps: Expected["steps"] = [];
  for (const [i, c] of plan.commands.entries()) {
    const seed = APPS[c.app as AppId];
    const app = apps[c.app];
    let outcome: Outcome;
    if (!seed || !app) [outcome] = [{ accepted: false, errors: [NOT_FOUND] }, states.add("refused: unknown application")];
    else {
      const errors: string[] = [];
      if (OWNERS[seed.positionId] !== c.actor) {
        errors.push(NOT_OWNER);
        states.add(c.actor === "ada" ? "refused: admin" : "refused: not the responsible");
      }
      if (app.stage !== "triage") {
        errors.push(NOT_TRIAGE);
        states.add("refused: not in triage");
      }
      const first = firstPhase(seed.positionId);
      if (c.outcome === "in_selection" && !first) {
        errors.push(NO_PHASES);
        states.add("refused: empty path");
      }
      if (c.outcome === "rejected" && !ACTIVE_REASONS.has(c.reason)) {
        errors.push(BAD_REASON);
        states.add(c.reason === "missing" ? "refused: unknown reason" : "refused: inactive reason");
      }
      if (errors.length > 0) outcome = { accepted: false, errors };
      else {
        const refs = { applicationId: c.app, candidateId: seed.candidateId, positionId: seed.positionId };
        Object.assign(app, { stageChangedAt: i, triagedAt: i, triagedBy: c.actor, triageNote: c.note ?? null });
        states.add(c.note === undefined ? "no note" : "note given");
        if (c.actor !== "olga") states.add("responsible of the other position");
        if (c.outcome === "in_selection") {
          if (app.phases.includes(first!)) states.add("phase already reached reused");
          else app.phases.push(first!);
          app.stage = "in_phases";
          states.add("entered the first phase");
          outcome = { accepted: true, result: { ...refs, stage: "in_phases", applicationPhaseId: `${c.app} @ ${first}` } };
        } else {
          Object.assign(app, { stage: "rejected", triageReasonId: c.reason });
          states.add("discarded");
          outcome = { accepted: true, result: { ...refs, stage: "rejected", applicationPhaseId: null } };
        }
      }
    }
    steps.push({ outcome, apps: structuredClone(apps) });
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
    candidate: ["c1", "c2", "c3", "c4"].map((id) => ({ id, firstName: id, lastName: "Neri" })),
    reason: [
      { id: "r1", label: "Non adatto", isActive: true },
      { id: "r2", label: "Ritirato", isActive: false },
    ],
    position: Object.entries(OWNERS).map(([id, ownerId]) => ({ id, title: "Dev", ownerId, engagementType: "internal", status: "open" })),
    positionPhase: PATH.map((p) => ({ ...p, positionId: "pos1", type: "technical" })),
    application: (Object.keys(APPS) as AppId[]).map((id) => ({
      id,
      candidateId: APPS[id].candidateId,
      positionId: APPS[id].positionId,
      stage: APPS[id].stage,
      decision: null,
      triageNote: null,
      triageReasonId: null,
      triagedAt: null,
      triagedBy: null,
      createdAt: new Date(),
      stageChangedAt: new Date(),
    })),
    applicationPhase: (Object.keys(APPS) as AppId[]).flatMap((id) => APPS[id].phases.map((positionPhaseId) => ({ id: `${id} @ ${positionPhaseId}`, applicationId: id, positionPhaseId, status: "pending" }))),
  });
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; result?: unknown; apps: Record<string, unknown> };

function readApps(): { apps: Record<string, AppRecord>; phaseNames: Map<string, string> } {
  const db = memoryPrisma.snapshot();
  const phaseNames = new Map((db.applicationPhase ?? []).map((p) => [p.id as string, `${p.applicationId as string} @ ${p.positionPhaseId as string}`]));
  const apps = Object.fromEntries(
    (db.application ?? []).map((a) => [
      a.id as string,
      {
        stage: a.stage as string,
        stageChangedAt: stepOf(a.stageChangedAt) as number | null,
        triagedAt: stepOf(a.triagedAt) as number | null,
        triagedBy: (a.triagedBy as string | null) ?? null,
        triageNote: a.triageNote as string | null,
        triageReasonId: a.triageReasonId as string | null,
        phases: (db.applicationPhase ?? []).filter((p) => p.applicationId === a.id && p.status === "pending").map((p) => p.positionPhaseId as string),
      },
    ]),
  );
  return { apps, phaseNames };
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed();
    for (const [i, c] of plan.commands.entries()) {
      vi.setSystemTime(BASE + (i + 1) * MINUTE);
      const input =
        c.outcome === "in_selection"
          ? { applicationId: c.app, outcome: c.outcome, ...(c.note === undefined ? {} : { note: c.note }) }
          : { applicationId: c.app, outcome: c.outcome, reasonId: c.reason, ...(c.note === undefined ? {} : { note: c.note }) };
      let outcome: Omit<StepObserved, "apps">;
      try {
        outcome = { accepted: true, result: await triageApplication({ userId: c.actor, role: c.actor === "ada" ? "admin" : "user" }, input) };
      } catch (error) {
        outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
      }
      const { apps, phaseNames } = readApps();
      const result = outcome.result as Record<string, unknown> | undefined;
      observe(`step ${i}`, {
        ...outcome,
        result: result && { ...result, applicationPhaseId: result.applicationPhaseId === null ? null : phaseNames.get(result.applicationPhaseId as string) ?? result.applicationPhaseId },
        apps,
      });
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

/** The acceptance and its reason, then (for the records law) the result and every application */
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

const LAW_WHO = "only the responsible triages";
const LAW_RECORDS = "triage records";

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => void) =>
  trace.map((o) => {
    if (o.checkpoint !== `step ${index}`) return o;
    const value = structuredClone(o.value) as StepObserved;
    edit(value);
    return { ...o, value };
  });

const common = {
  histories,
  resolve,
  model,
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("triage", () => {
  oracleProperty({
    owns: ["lib/services/applications.ts#triageApplication"],
    id: "triage/who",
    ...common,
    law: {
      statement: "For every triage, only the responsible of the application's position may triage it; an admin, another responsible or an interviewer is refused and nothing changes.",
      authority: AUTHORITY,
      limits: "Four actors: the two positions' responsibles, an admin and an interviewer.",
    },
    check: checkOf(LAW_WHO, false),
    calibrations: [
      {
        name: "the admin triages",
        law: LAW_WHO,
        history: { constructed: "triage refused" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void Object.assign(seen, { accepted: true, error: undefined })),
      },
    ],
  });

  oracleProperty({
    owns: [
      "lib/services/applications.ts#triageApplication",
      "lib/services/reasons.ts#requireActiveReason",
    ],
    id: "triage/records",
    ...common,
    law: {
      statement:
        "For every triage: accepted only for an application in triage; in selezione enters the first phase of the path by its order, refused on an empty path; scartato needs an active reason; either stores who triaged, when, and the note (none when not given), scartato its reason; the stage change stamps its time; the result names the application, candidate, position, new stage and phase entered.",
      authority: AUTHORITY,
      limits: "One path of three phases stored out of order, and one empty path.",
    },
    check: checkOf(LAW_RECORDS, true),
    calibrations: [
      {
        name: "the first phase stored instead of the first in order",
        law: LAW_RECORDS,
        history: { constructed: "triaged by the responsible" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void ((seen.apps.a1 as AppRecord).phases = ["pp-tech"])),
      },
      {
        name: "the note kept when none was given",
        law: LAW_RECORDS,
        history: { constructed: "triaged by the responsible" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void ((seen.apps.a2 as AppRecord).triageNote = "")),
      },
    ],
  });
});

describe("reads of triage", () => {
  oracleProperty({
    owns: ["lib/services/applications.ts#triageApplication"],
    ...projectedReads({ id: "triage/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
