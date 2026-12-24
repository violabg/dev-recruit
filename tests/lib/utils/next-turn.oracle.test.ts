/**
 * This oracle owns who acts next on an application whose rows contradict its
 * stage (`nextTurn`, lib/utils/next-turn.ts).
 *
 * ```ts
 * nextTurn({ stage: "in_phases", finalPending: false, currentPhase: null, … })                 // → null
 * nextTurn({ stage: "in_phases", finalPending: false, currentPhase: { status: "stopped" }, … }) // → null
 * ```
 *
 * The law, a decision by Paolo Bernardini (GitHub violabg), 2026-12-24: for
 * every application in its phases that waits for no final decision and has
 * no current phase, or a stopped one, nobody has the turn, whatever the
 * sessions of that phase say.
 *
 * How the oracle knows. No command leaves an application in this state (a
 * stop closes it, the last advance asks for the final decision), so the
 * driver gives the function the contradictory rows directly. The answer
 * owed is always the same: no turn.
 *
 * Limits: the turn of every application the commands can produce is the
 * turn oracle's (tests/lib/services/turn.oracle.test.ts).
 */
import { oracleProperty, differs, pass } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vitest";

import { nextTurn, type TurnInput, type TurnSession } from "@/lib/utils/next-turn";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-24, closing the open decision on nextTurn: an application in its phases with no current phase, or with a stopped one, and no final decision pending shows no turn";

const PEOPLE = [
  { id: "ivo", name: "Ivo" },
  { id: "piero", name: "Piero" },
];
const STATUSES = ["scheduled", "in_progress", "completed", "cancelled", "no_show"] as const satisfies readonly TurnSession["status"][];

/** A session of the stopped phase: its status, its interviewers and who sent the feedback */
type Session = { status: number; interviewers: number[]; submitted: number[] };
/** `sessions` null: no current phase at all */
type Row = { sessions: Session[] | null; hasPhases: boolean };
type Rows = { rows: Row[] };

const resolve = (plan: Rows) => plan;

const session = (status: (typeof STATUSES)[number], interviewers: number[], submitted: number[] = []): Session => ({
  status: STATUSES.indexOf(status),
  interviewers,
  submitted,
});
const stopped = (...sessions: Session[]): Row => ({ sessions, hasPhases: true });

const constructed = [
  {
    name: "contradictory rows",
    enters: ["no current phase", "stopped without sessions", "stopped with an open session", "stopped with feedback missing", "stopped with every feedback sent"],
    build: (): Rows => ({
      rows: [
        { sessions: null, hasPhases: true },
        stopped(),
        stopped(session("scheduled", [0])),
        stopped(session("completed", [0, 1], [0])),
        stopped(session("completed", [0], [0])),
      ],
    }),
  },
];

const people = fc.uniqueArray(fc.nat(PEOPLE.length - 1), { maxLength: PEOPLE.length });
const histories = {
  arbitrary: fc.record({
    rows: fc.array(
      fc.record({
        sessions: fc.option(fc.array(fc.record({ status: fc.nat(STATUSES.length - 1), interviewers: people, submitted: people }), { maxLength: 3 })),
        hasPhases: fc.boolean(),
      }),
      { minLength: 1, maxLength: 10 },
    ),
  }),
  states: constructed.flatMap((k) => k.enters),
  runs: 100,
  fixedSeeds: [20261224],
  constructed,
};

function stateOf({ sessions }: Row): string {
  if (!sessions) return "no current phase";
  if (sessions.length === 0) return "stopped without sessions";
  if (sessions.some((x) => x.status <= 1)) return "stopped with an open session";
  const owed = sessions.some((x) => STATUSES[x.status] === "completed" && x.interviewers.some((i) => !x.submitted.includes(i)));
  return owed ? "stopped with feedback missing" : "stopped with every feedback sent";
}

type Expected = { turns: null[]; states: string[] };
const model = (plan: Rows): Expected => ({
  turns: plan.rows.map(() => null),
  states: [...new Set(plan.rows.map(stateOf))],
});

const inputOf = ({ sessions, hasPhases }: Row): TurnInput => ({
  stage: "in_phases",
  owner: { id: "olga", name: "Olga" },
  currentPhase: sessions && {
    status: "stopped",
    sessions: sessions.map((x) => ({
      status: STATUSES[x.status]!,
      interviewers: x.interviewers.map((i) => PEOPLE[i]!),
      submittedIds: x.submitted.map((i) => PEOPLE[i]!.id),
    })),
  },
  finalPending: false,
  hasPhases,
});

async function driver(plan: Rows, observe: (checkpoint: string, value: unknown) => void) {
  plan.rows.forEach((row, i) => {
    try {
      observe(`row ${i}`, nextTurn(inputOf(row)));
    } catch (error) {
      observe(`row ${i}`, { threw: String(error) });
    }
  });
}

const LAW = "no turn";
function check(_plan: Rows, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const o of trace) {
    const verdict = differs(o.checkpoint, LAW, o.value, expected.turns[Number(o.checkpoint.slice(4))]);
    if (verdict) return verdict;
  }
  return pass;
}

describe("the turn of contradictory rows", () => {
  oracleProperty({
    owns: ["lib/utils/next-turn.ts#nextTurn"],
    id: "next-turn/no-phase",
    histories,
    resolve,
    model,
    reached: (_plan: Rows, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
    driver,
    law: {
      statement:
        "For every application in its phases that waits for no final decision and has no current phase, or a stopped one, nobody has the turn.",
      authority: AUTHORITY,
      limits: "The turn of the applications the commands can produce is the turn oracle's.",
    },
    check,
    calibrations: [
      {
        name: "the responsible asked to schedule a stopped phase",
        law: LAW,
        history: { constructed: "contradictory rows" },
        corrupt: (trace) =>
          trace.map((o) => (o.checkpoint === "row 1" ? { ...o, value: { people: [{ id: "olga", name: "Olga" }], action: "pianificare la sessione" } } : o)),
      },
    ],
  });
});
