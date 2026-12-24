/**
 * This oracle owns what a session command stores and returns: the session's
 * date, length, link, creator, panel, sequence and questions, the times it
 * started and ended, the exercise attempt that ends with it, and the refs
 * each command returns. It owns the session commands of
 * lib/services/sessions.ts, checked on the database after every step.
 *
 * ```ts
 * scheduleSession(olga, { applicationPhaseId: "ap1", scheduledAt: "2027-01-11T14:30:00+01:00", durationMinutes: 90, meetingUrl: "", interviewerIds: ["ivo", "luca"] })
 * // → { applicationId: "app1", candidateId: "c1", positionId: "pos1", sessionId, applicationPhaseId: "ap1" }; stored 13:30Z, 90 minutes, no link, by olga, sequence 0
 * scheduleSession(olga, { …, interviewerIds: ["ivo", "bina"] }) // → refused: bina is disabled
 * rescheduleSession(ada, { sessionId, …, interviewerIds: ["luca", "nina"] }) // → sequence 1, panel luca and nina, questions kept
 * completeSession(ada, { sessionId }) // → endedAt now; the candidate's attempt in progress completed now, a pending one cancelled
 * saveSessionQuestions(ada, { sessionId, questions }) // → the session's questions are exactly these, in this order; refused once started
 * scheduleSession(olga, { …, scheduledAt: "2027-01-10T08:45:00Z" }) // → refused: app1's earlier interview, planned until 08:30, ended at 09:00
 * ```
 *
 * Why does removing an interviewer on reschedule depend on other sessions?
 * It must not: the refusal for a removed interviewer who already wrote
 * feedback counts only their feedback on this session. Ivo, started on
 * app2's session, is still removable from app1's session that has not
 * started.
 *
 * The session record is what the panel, the calendar invite and the history
 * read: a value stored wrong or a ref pointing at another application sends
 * the invite, the cache refresh or the feedback to the wrong place.
 *
 * The laws, decisions by Paolo Bernardini (GitHub violabg), 2026-12-13.
 * Session refs: for every accepted session command, the result names the
 * session, its application, phase, candidate and position as stored, and
 * completing also names the session's exercise attempt, or null. Attempt
 * ends with its session: completing a session completes, at that moment, its
 * attempt in progress and cancels a pending one; a finished attempt keeps
 * its time; a session cancelled or marked no-show cancels its open attempt.
 * Session times: starting records the start time, completing the end time.
 * Stored schedule: every accepted schedule stores the date,
 * length, link (empty is no link), creator and panel, sequence 0; a panel
 * with a missing or disabled user is refused; rescheduling works only while
 * the session is scheduled, stores the new date, length, link and panel,
 * increments the sequence and keeps the questions, but never removes an
 * interviewer who already has feedback on the session. Session questions:
 * questions are saved only while the session is scheduled, and saving
 * replaces them with the text, order, origin and source sent. Session
 * dates: a schedule or reschedule is refused when its date is in the past,
 * or when it starts before the end (start plus length) of another session
 * of the same application that was not cancelled, in an earlier phase or
 * the same one; a held interview ends when it was completed, any other (and
 * a held one with no recorded end) at its planned end; a session may start
 * exactly when another ends. app1 has an earlier phase with an interview
 * planned 08:00–08:30 that ran until 09:00, one held with no recorded end,
 * and a cancelled one that overlaps a later date and must not count.
 *
 * How the oracle knows. The model replays the commands on plain records of
 * two applications in two positions, so a ref or a query that mixes them up
 * is visible. The driver runs the real services on the in-memory database
 * (tests/mocks/memory-prisma.ts), with the clock set to a distinct minute
 * per step, and reads every session back after each step; a stored time is
 * reported as the step whose minute it is, and the questions come with
 * whether their orders are distinct numbers, since the order column is what
 * keeps them in the order saved. The candidate's side of the
 * exercise (opening, starting, finishing it) runs through the real services
 * only to put an attempt in each state.
 *
 * Limits: the date of a session the admin corrects is an override, not
 * checked. The only admin correction driven is putting the latest session
 * back to scheduled (`adminUpdateSession`), the one way a scheduled session
 * comes to hold feedback drafts or an exercise attempt. Permissions are the
 * access oracle's, so the actors are an admin and the positions'
 * responsible.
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

import {
  cancelSession,
  completeSession,
  markSessionNoShow,
  rescheduleSession,
  saveSessionQuestions,
  scheduleSession,
  startSession,
} from "@/lib/services/sessions";
import { openSessionExercise } from "@/lib/services/session-exercises";
import { completeExerciseAttempt, startExerciseAttempt } from "@/lib/services/exercise-attempts";
import { UserError } from "@/lib/services/user-error";
import { adminUpdateSession } from "@/lib/services/admin-corrections";

const AUTHORITY = "Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13, on the session commands of lib/services/sessions.ts";

const NOT_FOUND = "Sessione non trovata";
const ACTIVE_MESSAGE = "La fase ha già una sessione attiva";
const PANEL_MESSAGE = "Uno o più intervistatori non sono utenti dell'app";
const STATE_MESSAGE = "Operazione non consentita nello stato attuale della sessione";
const QUESTIONS_MESSAGE = "Le domande personalizzate si modificano solo prima della sessione";
const WROTE_MESSAGE = "Un intervistatore che ha già scritto i riscontri non si può togliere";
const PAST_MESSAGE = "La data della sessione è già passata";
const ORDER_MESSAGE = "La sessione deve iniziare dopo la fine delle altre sessioni della candidatura";

// ---------------------------------------------------------------- histories

const OPS = ["schedule", "reschedule", "start", "complete", "cancel", "noShow", "save", "open", "candidateStart", "candidateFinish", "adminBack"] as const;
type Op = (typeof OPS)[number];
const COMMANDS: readonly Op[] = ["schedule", "reschedule", "start", "complete", "cancel", "noShow", "save"];

const APPS = [
  { applicationId: "app1", candidateId: "c1", positionId: "pos1", applicationPhaseId: "ap1" },
  { applicationId: "app2", candidateId: "c2", positionId: "pos2", applicationPhaseId: "ap2" },
] as const;
/** Who organizes: an admin or the positions' responsible */
const ORGANIZERS = ["ada", "olga"] as const;
/** Panel candidates: bina is disabled, ghost is no user at all */
const POOL = ["ivo", "luca", "nina", "bina", "ghost"] as const;
const INVALID = new Set<string>(["bina", "ghost"]);
const WHENS = [
  // The end of app1's interview in its earlier phase
  { input: "2027-01-10T09:00:00.000Z", at: "2027-01-10T09:00:00.000Z" },
  { input: "2027-01-11T14:30:00+01:00", at: "2027-01-11T13:30:00.000Z" },
  // Before the clock of every step
  { input: "2026-12-31T09:00:00.000Z", at: "2026-12-31T09:00:00.000Z" },
  { input: "2027-01-12T10:00:00.000Z", at: "2027-01-12T10:00:00.000Z" },
  // During app1's interview in its earlier phase
  { input: "2027-01-10T08:45:00.000Z", at: "2027-01-10T08:45:00.000Z" },
  // The clock of the first step
  { input: "2027-01-01T00:01:00.000Z", at: "2027-01-01T00:01:00.000Z" },
  { input: "2027-01-13T10:00:00.000Z", at: "2027-01-13T10:00:00.000Z" },
  // During app1's earlier interview that has no recorded end
  { input: "2027-01-09T09:30:00.000Z", at: "2027-01-09T09:30:00.000Z" },
] as const;
const PAST = 2;
const LATER = 3;
const DURING_EARLIER = 4;
const FIRST_MINUTE = 5;
const LATEST = 6;
const DURING_UNRECORDED = 7;
/**
 * app1's sessions of its earlier phase: one held that ran late (planned 08:00–08:30, ended 09:00),
 * one held with no recorded end, one cancelled (which never counts)
 */
const EARLIER = [
  { id: "held-earlier", status: "completed", at: "2027-01-10T08:00:00.000Z", durationMinutes: 30, endedAt: "2027-01-10T09:00:00.000Z" },
  { id: "cancelled-earlier", status: "cancelled", at: "2027-01-11T13:00:00.000Z", durationMinutes: 120, endedAt: null },
  { id: "unrecorded-earlier", status: "completed", at: "2027-01-09T09:00:00.000Z", durationMinutes: 60, endedAt: null },
] as const;
const DURATIONS = [30, 90] as const;
const LINKS = [
  { input: undefined, stored: null },
  { input: "", stored: null },
  { input: "https://meet.example.com/abc", stored: "https://meet.example.com/abc" },
] as const;
type QuestionInput = { text: string; origin: "cv" | "resume_gap" | "manual"; sourceRef?: string };
const QUESTION_SETS: QuestionInput[][] = [
  [],
  [{ text: "Parlami del progetto Alfa", origin: "cv", sourceRef: "CV p.1" }],
  [
    { text: "Come gestisci i conflitti?", origin: "manual" },
    { text: "Perché un anno di pausa?", origin: "resume_gap", sourceRef: "2019" },
  ],
];

type Step = { op: number; app: number; who: number; panel: number; when: number; duration: number; link: number; questions: number };
type History = { steps: Step[] };
type Command = { op: Op; app: number; who: string; panel: string[]; when: (typeof WHENS)[number]; duration: number; link: (typeof LINKS)[number]; questions: QuestionInput[] };
type Plan = { history: History; commands: Command[] };

const panelOf = (mask: number) => POOL.filter((_, i) => mask & (1 << i));

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((step) => ({
    op: OPS[step.op]!,
    app: step.app,
    who: ORGANIZERS[step.who]!,
    panel: panelOf(step.panel),
    when: WHENS[step.when]!,
    duration: DURATIONS[step.duration]!,
    link: LINKS[step.link]!,
    questions: QUESTION_SETS[step.questions]!,
  })),
});

const IVO = 1;
const LUCA = 2;
const NINA = 4;
const BINA = 8;
const GHOST = 16;
/** A step by name, for the constructed histories */
const s = (op: Op, options: Partial<Omit<Step, "op">> = {}): Step => ({
  op: OPS.indexOf(op),
  app: options.app ?? 0,
  who: options.who ?? 0,
  panel: options.panel ?? IVO,
  when: options.when ?? 0,
  duration: options.duration ?? 0,
  link: options.link ?? 2,
  questions: options.questions ?? 1,
});

const constructed = [
  {
    name: "a session rescheduled while another application's session runs",
    enters: ["scheduled by the responsible", "empty link", "rescheduled", "rescheduled twice", "interviewer removed", "interviewer added", "questions kept on reschedule", "removed interviewer has feedback elsewhere", "no link given"],
    build: (): History => ({
      steps: [
        s("schedule", { panel: IVO | LUCA, who: 1, when: 1, duration: 1, link: 1 }),
        s("schedule", { app: 1, panel: IVO }),
        s("save"),
        s("start", { app: 1 }),
        s("reschedule", { panel: LUCA | NINA, link: 0, duration: 1 }),
        s("reschedule", { panel: IVO | LUCA | NINA, when: 1, who: 1 }),
      ],
    }),
  },
  {
    // The rescheduled session is not the first one stored, and shares an interviewer with it
    name: "the second application's session rescheduled",
    enters: ["rescheduled", "interviewer removed", "interviewer added"],
    build: (): History => ({ steps: [s("schedule", { panel: IVO | LUCA }), s("schedule", { app: 1, panel: IVO | NINA }), s("reschedule", { app: 1, panel: LUCA | NINA, when: 1, duration: 1, link: 1 })] }),
  },
  {
    name: "panels refused",
    enters: ["disabled user refused", "unknown user refused", "phase already has an active session", "reschedule refused for the panel"],
    build: (): History => ({
      steps: [s("schedule", { panel: IVO | BINA }), s("schedule", { panel: GHOST }), s("schedule", { panel: NINA }), s("schedule", { panel: LUCA }), s("reschedule", { panel: NINA | BINA }), s("reschedule", { panel: GHOST })],
    }),
  },
  {
    name: "questions saved, replaced and cleared",
    enters: ["questions saved", "questions replaced", "questions cleared", "questions refused after the start", "reschedule refused in its state"],
    build: (): History => ({
      steps: [
        s("schedule", { app: 1 }),
        s("save", { app: 1, questions: 1 }),
        s("schedule"),
        s("save", { questions: 2 }),
        s("save", { questions: 1 }),
        s("save", { questions: 0 }),
        s("save", { questions: 2 }),
        s("start"),
        s("save", { questions: 1 }),
        s("reschedule", { panel: NINA }),
      ],
    }),
  },
  {
    name: "exercise attempts in every state when the session ends",
    enters: ["completed with an attempt in progress", "completed with a pending attempt", "completed after the candidate finished", "completed without an attempt", "started"],
    build: (): History => ({
      steps: [
        s("schedule"), s("start"), s("open"), s("candidateStart"), s("complete"),
        s("schedule", { app: 1 }), s("start", { app: 1 }), s("open", { app: 1 }), s("complete", { app: 1 }),
        s("schedule", { when: 1 }), s("start"), s("open"), s("candidateStart"), s("candidateFinish"), s("complete"),
        s("schedule", { app: 1, when: 1 }), s("start", { app: 1 }), s("complete", { app: 1 }),
        s("schedule", { app: 1, when: LATER }), s("start", { app: 1 }), s("open", { app: 1 }), s("candidateStart", { app: 1 }), s("complete", { app: 1 }),
      ],
    }),
  },
  {
    name: "cancelled, no-show and commands out of order",
    enters: ["cancelled", "no-show", "command without a session", "command refused in its state"],
    build: (): History => ({
      steps: [
        s("start", { app: 1 }), s("reschedule", { app: 1 }), s("save", { app: 1 }), s("cancel", { app: 1 }),
        s("schedule"), s("complete"), s("cancel"), s("schedule", { panel: LUCA }), s("noShow"), s("start"), s("noShow"),
      ],
    }),
  },
];

constructed.push(
  {
    // Ivo's feedback draft exists from the first start: he cannot leave the panel, Nina can join it
    name: "an interview put back to scheduled by admin",
    enters: ["put back to scheduled by admin", "removal of an interviewer with feedback refused", "cancelled with an open attempt"],
    build: (): History => ({
      steps: [s("schedule", { panel: IVO | LUCA }), s("start"), s("open"), s("candidateStart"), s("adminBack"), s("reschedule", { panel: LUCA }), s("reschedule", { panel: IVO | LUCA | NINA }), s("cancel")],
    }),
  },
  {
    name: "a no-show after the admin put the interview back",
    enters: ["put back to scheduled by admin", "cancelled with an open attempt", "no-show"],
    build: (): History => ({ steps: [s("schedule", { app: 1 }), s("start", { app: 1 }), s("open", { app: 1 }), s("adminBack", { app: 1 }), s("save", { app: 1 }), s("noShow", { app: 1 })] }),
  },
);

constructed.push({
  name: "session dates",
  enters: [
    "refused during an earlier phase's interview",
    "scheduled when an earlier interview ends",
    "reschedule into the past refused",
    "re-run at the planned time of a held interview",
    "cancelled session not counted",
    "re-run before a no-show ends refused",
    "reschedule before another interview ends refused",
    "date in the past refused",
    "reschedule refused in its state",
    "active session refused at a free date",
  ],
  build: (): History => ({
    steps: [
      s("schedule", { when: DURING_EARLIER }),
      s("schedule"),
      s("reschedule", { when: PAST }),
      s("start"),
      s("complete"),
      // Held: a free date does not make it reschedulable
      s("reschedule", { when: LATER }),
      // The held interview ended at its real end, before its planned end
      s("schedule"),
      s("noShow"),
      s("schedule"),
      s("schedule", { when: 1, duration: 1 }),
      s("reschedule"),
      s("schedule", { app: 1, when: PAST }),
      // A free date, but the phase already has its active session
      s("schedule", { when: LATEST }),
    ],
  }),
});

constructed.push({
  name: "an earlier interview with no recorded end",
  enters: ["refused before the planned end of an interview with no recorded end"],
  build: (): History => ({ steps: [s("schedule", { when: DURING_UNRECORDED })] }),
});

constructed.push({
  name: "a session at the current minute",
  enters: ["scheduled at the current minute"],
  build: (): History => ({ steps: [s("schedule", { app: 1, when: FIRST_MINUTE })] }),
});

const STATES = [...new Set(constructed.flatMap((c) => c.enters))];

const stepArbitrary = fc.record({
  op: fc.integer({ min: 0, max: OPS.length - 1 }),
  app: fc.integer({ min: 0, max: 1 }),
  who: fc.integer({ min: 0, max: 1 }),
  panel: fc.integer({ min: 1, max: 31 }),
  when: fc.integer({ min: 0, max: WHENS.length - 1 }),
  duration: fc.integer({ min: 0, max: DURATIONS.length - 1 }),
  link: fc.integer({ min: 0, max: LINKS.length - 1 }),
  questions: fc.integer({ min: 0, max: QUESTION_SETS.length - 1 }),
});

const histories = {
  arbitrary: fc.record({ steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 24 }) }),
  states: STATES,
  runs: 40,
  fixedSeeds: [20261213],
  constructed,
};

// ---------------------------------------------------------------- model

type Question = { text: string; origin: string; sourceRef: string | null };
type Attempt = { status: string; completedAt: number | null };
/** A session as the laws describe it; times are step indexes */
type Record_ = {
  status: string;
  at: string;
  durationMinutes: number;
  meetingUrl: string | null;
  createdBy: string;
  sequence: number;
  panel: string[];
  startedAt: number | null;
  endedAt: number | null;
  questions: Question[];
  /** The questions' orders are distinct numbers, so their order is the one saved */
  ordered: boolean;
  attempt: Attempt | null;
};
type Refs = { applicationId: string; candidateId: string; positionId: string; sessionId: string; applicationPhaseId: string; exerciseAttemptId?: string | null };
type Outcome = { accepted: boolean; errors?: string[]; result?: Refs };
type Expected = { steps: Array<{ op: Op; outcome: Outcome; sessions: Record<string, Record_> }>; states: string[] };

const sorted = (ids: readonly string[]) => [...ids].sort();
const ACTIVE = ["scheduled", "in_progress"];
/** Sessions are named by application and creation order: "app1#0" */
const labelOf = (app: number, index: number) => `${APPS[app]!.applicationId}#${index}`;
const attemptLabel = (session: string) => `attempt of ${session}`;

const MINUTES = 60_000;
const plannedEndOf = (x: { at: string; durationMinutes: number }) => Date.parse(x.at) + x.durationMinutes * MINUTES;
/** A held interview ends when it was completed; any other, and a held one with no recorded end, at its planned end */
const endOf = (x: { status: string; at: string; durationMinutes: number; endedAt: number | string | null }) =>
  x.status === "completed" && x.endedAt !== null ? (typeof x.endedAt === "number" ? timeOf(x.endedAt) : Date.parse(x.endedAt)) : plannedEndOf(x);

function model(plan: Plan): Expected {
  const sessions: Array<Array<{ label: string; record: Record_ }>> = [[], []];
  const states = new Set<string>();
  /**
   * Session dates: not in the past, and not before the end of another session
   * of the application that was not cancelled, its earlier phase included
   */
  const dateErrors = (c: Command, i: number, self?: Record_): string[] => {
    const start = Date.parse(c.when.at);
    const others = [...(c.app === 0 ? EARLIER : []), ...sessions[c.app]!.map((x) => x.record).filter((x) => x !== self)].filter((x) => x.status !== "cancelled");
    const past = start < timeOf(i);
    const before = others.filter((x) => start < endOf(x));
    if (past) states.add(c.op === "schedule" ? "date in the past refused" : "reschedule into the past refused");
    if (before.length > 0) {
      if (before.some((x) => x.at === EARLIER[2].at)) states.add("refused before the planned end of an interview with no recorded end");
      else if (before.some((x) => x.at === EARLIER[0].at)) states.add("refused during an earlier phase's interview");
      else if (c.op === "reschedule") states.add("reschedule before another interview ends refused");
      else if (before.some((x) => x.status === "no_show")) states.add("re-run before a no-show ends refused");
    }
    return [...(past ? [PAST_MESSAGE] : []), ...(before.length > 0 ? [ORDER_MESSAGE] : [])];
  };
  /** Who has a feedback draft on each session: the panel of every start */
  const drafted = new Map<string, Set<string>>();
  const steps: Expected["steps"] = [];

  for (const [i, c] of plan.commands.entries()) {
    const own = sessions[c.app]!;
    const latest = own.at(-1);
    const refs = (label: string): Refs => ({ ...APPS[c.app]!, sessionId: label });
    const badPanel = c.panel.some((id) => INVALID.has(id));
    let outcome: Outcome = { accepted: true };
    const refuse = (...errors: string[]) => (outcome = { accepted: false, errors });
    // A command on a session needs one; the setup steps of the candidate do nothing without it
    if (c.op !== "schedule" && !latest) {
      if (COMMANDS.includes(c.op)) [outcome] = [{ accepted: false, errors: [NOT_FOUND] }, states.add("command without a session")];
      steps.push({ op: c.op, outcome, sessions: snapshotOf(sessions) });
      continue;
    }
    const session = latest?.record;
    switch (c.op) {
      case "schedule": {
        const active = own.some((x) => ACTIVE.includes(x.record.status));
        if (active) states.add("phase already has an active session");
        if (c.panel.includes("bina")) states.add("disabled user refused");
        if (c.panel.includes("ghost")) states.add("unknown user refused");
        const dates = dateErrors(c, i);
        if (active && dates.length === 0) states.add("active session refused at a free date");
        if (active || badPanel || dates.length > 0) {
          refuse(...(active ? [ACTIVE_MESSAGE] : []), ...(badPanel ? [PANEL_MESSAGE] : []), ...dates);
          break;
        }
        if (c.app === 0 && Date.parse(c.when.at) === endOf(EARLIER[0])) states.add("scheduled when an earlier interview ends");
        if (Date.parse(c.when.at) === timeOf(i)) states.add("scheduled at the current minute");
        if (own.some((x) => x.record.status === "completed" && Date.parse(c.when.at) < plannedEndOf(x.record))) states.add("re-run at the planned time of a held interview");
        if (c.app === 0 && Date.parse(c.when.at) < endOf(EARLIER[1])) states.add("cancelled session not counted");
        const label = labelOf(c.app, own.length);
        own.push({
          label,
          record: { status: "scheduled", at: c.when.at, durationMinutes: c.duration, meetingUrl: c.link.stored, createdBy: c.who, sequence: 0, panel: sorted(c.panel), startedAt: null, endedAt: null, questions: [], ordered: true, attempt: null },
        });
        if (c.who === "olga") states.add("scheduled by the responsible");
        if (c.link.input === "") states.add("empty link");
        if (c.link.input === undefined) states.add("no link given");
        outcome = { accepted: true, result: refs(label) };
        break;
      }
      case "reschedule": {
        const wrongState = session!.status !== "scheduled";
        const removed = session!.panel.filter((id) => !c.panel.includes(id));
        const wrote = removed.some((id) => drafted.get(latest!.label)?.has(id));
        if (wrongState) states.add("reschedule refused in its state");
        if (badPanel) states.add("reschedule refused for the panel");
        if (wrote && !wrongState) states.add("removal of an interviewer with feedback refused");
        const dates = wrongState ? [] : dateErrors(c, i, session);
        if (wrongState || badPanel || wrote || dates.length > 0) {
          refuse(...(wrongState ? [STATE_MESSAGE] : []), ...(badPanel ? [PANEL_MESSAGE] : []), ...(wrote ? [WROTE_MESSAGE] : []), ...dates);
          break;
        }
        if (removed.length > 0) states.add("interviewer removed");
        if (c.panel.some((id) => !session!.panel.includes(id))) states.add("interviewer added");
        const elsewhere = sessions.flat().filter((x) => x.record !== session && x.record.startedAt !== null);
        if (removed.some((id) => elsewhere.some((x) => x.record.panel.includes(id)))) states.add("removed interviewer has feedback elsewhere");
        if (session!.questions.length > 0) states.add("questions kept on reschedule");
        if (c.link.input === undefined) states.add("no link given");
        Object.assign(session!, { at: c.when.at, durationMinutes: c.duration, meetingUrl: c.link.stored, panel: sorted(c.panel), sequence: session!.sequence + 1 });
        states.add(session!.sequence > 1 ? "rescheduled twice" : "rescheduled");
        outcome = { accepted: true, result: refs(latest!.label) };
        break;
      }
      case "start":
        if (session!.status !== "scheduled") [outcome] = [{ accepted: false, errors: [STATE_MESSAGE] }, states.add("command refused in its state")];
        else {
          Object.assign(session!, { status: "in_progress", startedAt: i });
          drafted.set(latest!.label, new Set([...(drafted.get(latest!.label) ?? []), ...session!.panel]));
          states.add("started");
          outcome = { accepted: true, result: refs(latest!.label) };
        }
        break;
      case "complete": {
        if (session!.status !== "in_progress") {
          [outcome] = [{ accepted: false, errors: [STATE_MESSAGE] }, states.add("command refused in its state")];
          break;
        }
        Object.assign(session!, { status: "completed", endedAt: i });
        const attempt = session!.attempt;
        if (!attempt) states.add("completed without an attempt");
        else if (attempt.status === "in_progress") [attempt.status, attempt.completedAt] = ["completed", i, states.add("completed with an attempt in progress")];
        else if (attempt.status === "pending") [attempt.status] = ["cancelled", states.add("completed with a pending attempt")];
        else states.add("completed after the candidate finished");
        outcome = { accepted: true, result: { ...refs(latest!.label), exerciseAttemptId: attempt ? attemptLabel(latest!.label) : null } };
        break;
      }
      case "cancel":
      case "noShow":
        if (session!.status !== "scheduled") [outcome] = [{ accepted: false, errors: [STATE_MESSAGE] }, states.add("command refused in its state")];
        else {
          session!.status = c.op === "cancel" ? "cancelled" : "no_show";
          states.add(c.op === "cancel" ? "cancelled" : "no-show");
          // The interview did not take place: an open attempt is cancelled
          if (session!.attempt && ["pending", "in_progress"].includes(session!.attempt.status)) [session!.attempt.status] = ["cancelled", states.add("cancelled with an open attempt")];
          outcome = { accepted: true, result: refs(latest!.label) };
        }
        break;
      case "save":
        if (session!.status !== "scheduled") [outcome] = [{ accepted: false, errors: [QUESTIONS_MESSAGE] }, states.add("questions refused after the start")];
        else {
          if (c.questions.length === 0 && session!.questions.length > 0) states.add("questions cleared");
          else if (session!.questions.length > 0) states.add("questions replaced");
          else if (c.questions.length > 0) states.add("questions saved");
          session!.questions = c.questions.map((q) => ({ text: q.text, origin: q.origin, sourceRef: q.sourceRef ?? null }));
          outcome = { accepted: true, result: refs(latest!.label) };
        }
        break;
      // The candidate's side: the exercise opens once, during the session
      case "open":
        if (session!.status === "in_progress" && !session!.attempt) session!.attempt = { status: "pending", completedAt: null };
        break;
      case "candidateStart":
        if (session!.status === "in_progress" && session!.attempt?.status === "pending") session!.attempt.status = "in_progress";
        break;
      // An admin correction puts the latest session back to scheduled; everything else it holds stays
      case "adminBack":
        session!.status = "scheduled";
        states.add("put back to scheduled by admin");
        break;
      case "candidateFinish":
        if (session!.status === "in_progress" && session!.attempt && ["pending", "in_progress"].includes(session!.attempt.status)) session!.attempt = { status: "completed", completedAt: i };
        break;
    }
    steps.push({ op: c.op, outcome, sessions: snapshotOf(sessions) });
  }
  return { steps, states: [...states] };
}

function snapshotOf(sessions: Array<Array<{ label: string; record: Record_ }>>): Record<string, Record_> {
  return structuredClone(Object.fromEntries(sessions.flat().map((x) => [x.label, x.record])));
}

// ---------------------------------------------------------------- driver

const BASE = Date.UTC(2027, 0, 1);
const MINUTE = 60_000;
/** The clock of step i, so a stored time names the step that wrote it */
const timeOf = (i: number) => BASE + (i + 1) * MINUTE;
const stepOf = (value: unknown): number | string | null => {
  if (value === null || value === undefined) return null;
  const index = ((value as Date).getTime() - BASE) / MINUTE - 1;
  return Number.isInteger(index) && index >= 0 ? index : `stray ${String(value)}`;
};

function seed() {
  memoryPrisma.load({
    user: [
      { id: "ada", name: "Ada", actor: "admin", banned: false, emailVerified: true },
      { id: "olga", name: "Olga", actor: "user", banned: false, emailVerified: true },
      ...["ivo", "luca", "nina"].map((id) => ({ id, name: id, actor: "user", banned: false, emailVerified: true })),
      { id: "bina", name: "Bina", actor: "user", banned: true, emailVerified: true },
    ],
    candidate: APPS.map((a) => ({ id: a.candidateId, firstName: a.candidateId, lastName: "Neri" })),
    position: APPS.map((a) => ({ id: a.positionId, title: "Dev", ownerId: "olga", engagementType: "internal", status: "open" })),
    positionPhase: [
      ...APPS.map((a, i) => ({ id: `pp${i + 1}`, positionId: a.positionId, name: "Tecnico", type: "technical", order: 1 })),
      { id: "pp0", positionId: "pos1", name: "Conoscitivo", type: "screening", order: 0 },
    ],
    application: APPS.map((a) => ({ id: a.applicationId, candidateId: a.candidateId, positionId: a.positionId, stage: "in_phases", decision: null, createdAt: new Date(BASE) })),
    applicationPhase: [
      ...APPS.map((a, i) => ({ id: a.applicationPhaseId, applicationId: a.applicationId, positionPhaseId: `pp${i + 1}`, status: "pending" })),
      { id: "ap0", applicationId: "app1", positionPhaseId: "pp0", status: "advanced" },
    ],
    phaseSession: EARLIER.map((x) => ({ id: x.id, applicationPhaseId: "ap0", status: x.status, scheduledAt: new Date(x.at), durationMinutes: x.durationMinutes, meetingUrl: null, createdBy: "olga", sequence: 0, startedAt: null, endedAt: x.endedAt === null ? null : new Date(x.endedAt) })),
    exercise: APPS.map((a, i) => ({ id: `ex${i + 1}`, title: "Esercizio", positionId: a.positionId, positionPhaseId: `pp${i + 1}`, createdBy: "olga", createdAt: new Date(BASE) })),
    question: [{ id: "q1", type: "open_question", question: "Spiega una closure", keywords: [], options: [], isFavorite: false, archiveUrl: null }],
    exerciseQuestion: APPS.map((_, i) => ({ id: `eq${i + 1}`, exerciseId: `ex${i + 1}`, questionId: "q1", order: 0 })),
  });
}

type Seen = Omit<Record_, "startedAt" | "endedAt" | "attempt"> & {
  startedAt: number | string | null;
  endedAt: number | string | null;
  attempt: { status: string; completedAt: number | string | null } | null;
};
type StepObserved = { op: Op; accepted: boolean; error?: string; crash?: boolean; result?: unknown; sessions: Record<string, Seen> };

/** Every session read back, named by application and creation order */
function readSessions(): { sessions: Record<string, Seen>; labels: Map<string, string> } {
  const db = memoryPrisma.snapshot();
  const labels = new Map<string, string>();
  const sessions: Record<string, Seen> = {};
  for (const [app, refs] of APPS.entries()) {
    const own = (db.phaseSession ?? []).filter((x) => x.applicationPhaseId === refs.applicationPhaseId);
    for (const [index, row] of own.entries()) {
      const label = labelOf(app, index);
      const id = row.id as string;
      labels.set(id, label);
      const attempt = (db.exerciseAttempt ?? []).find((x) => x.phaseSessionId === id);
      const questions = (db.sessionPreparationItem ?? []).filter((x) => x.sessionId === id).sort((a, b) => (a.order as number) - (b.order as number));
      if (attempt) labels.set(attempt.id as string, attemptLabel(label));
      sessions[label] = {
        status: row.status as string,
        at: (row.scheduledAt as Date).toISOString(),
        durationMinutes: row.durationMinutes as number,
        meetingUrl: row.meetingUrl as string | null,
        createdBy: row.createdBy as string,
        sequence: row.sequence as number,
        panel: sorted((db.sessionInterviewer ?? []).filter((x) => x.sessionId === id).map((x) => x.userId as string)),
        startedAt: stepOf(row.startedAt),
        endedAt: stepOf(row.endedAt),
        questions: questions.map((x) => ({ text: x.text as string, origin: x.origin as string, sourceRef: x.sourceRef as string | null })),
        ordered: questions.every((x, i) => typeof x.order === "number" && (i === 0 || x.order > (questions[i - 1]!.order as number))),
        attempt: attempt ? { status: attempt.status as string, completedAt: stepOf(attempt.completedAt) } : null,
      };
    }
  }
  return { sessions, labels };
}

/** Production ids in a result, replaced by the names the model uses */
const named = (result: unknown, labels: Map<string, string>): unknown =>
  Object.fromEntries(Object.entries(result as Record<string, unknown>).map(([key, value]) => [key, typeof value === "string" ? labels.get(value) ?? value : value]));

async function run(c: Command, sessionId: string): Promise<unknown> {
  const admin = { userId: "ada", role: "admin" as const };
  const organizer = { userId: c.who, role: c.who === "ada" ? ("admin" as const) : ("user" as const) };
  const when = { scheduledAt: c.when.input, durationMinutes: c.duration, interviewerIds: c.panel, ...(c.link.input === undefined ? {} : { meetingUrl: c.link.input }) };
  const token = () => (memoryPrisma.snapshot().exerciseAttempt ?? []).find((x) => x.phaseSessionId === sessionId)?.token as string;
  switch (c.op) {
    case "schedule":
      return scheduleSession(organizer, { applicationPhaseId: APPS[c.app]!.applicationPhaseId, ...when });
    case "reschedule":
      return rescheduleSession(organizer, { sessionId, ...when });
    case "start":
      return startSession(admin, { sessionId });
    case "complete":
      return completeSession(admin, { sessionId });
    case "cancel":
      return cancelSession(organizer, { sessionId });
    case "noShow":
      return markSessionNoShow(admin, { sessionId });
    case "save":
      return saveSessionQuestions(admin, { sessionId, questions: c.questions });
    case "open":
      return openSessionExercise(admin, { sessionId });
    case "candidateStart":
      return startExerciseAttempt(token());
    case "candidateFinish":
      return completeExerciseAttempt(token());
    case "adminBack": {
      const row = (memoryPrisma.snapshot().phaseSession ?? []).find((x) => x.id === sessionId)!;
      return adminUpdateSession(
        memoryPrisma.db,
        { actor: admin, reason: "Correzione dell'amministratore" },
        sessionId,
        {
          scheduledAt: (row.scheduledAt as Date).toISOString(),
          durationMinutes: row.durationMinutes as number,
          meetingUrl: (row.meetingUrl as string | null) ?? null,
          status: "scheduled",
        },
      );
    }
  }
}

const hasAttempt = (sessionId: string) => (memoryPrisma.snapshot().exerciseAttempt ?? []).some((x) => x.phaseSessionId === sessionId);

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed();
    let labels = new Map<string, string>();
    for (const [i, c] of plan.commands.entries()) {
      vi.setSystemTime(timeOf(i));
      const latest = [...labels].filter(([, label]) => label.startsWith(`${APPS[c.app]!.applicationId}#`)).at(-1)?.[0];
      // The candidate's steps need a session, and an attempt for its token
      const idle = !COMMANDS.includes(c.op) && (!latest || (c.op.startsWith("candidate") && !hasAttempt(latest)));
      let outcome: Omit<StepObserved, "sessions" | "op"> = { accepted: true };
      if (!idle) {
        try {
          const result = await run(c, latest ?? "missing");
          outcome = { accepted: true, result: COMMANDS.includes(c.op) ? result : undefined };
        } catch (error) {
          outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
        }
      }
      const read = readSessions();
      labels = read.labels;
      observe(`step ${i}`, { op: c.op, ...outcome, result: outcome.result === undefined ? undefined : named(outcome.result, labels), sessions: read.sessions });
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

type Field = keyof Record_;
/**
 * One check per law: the acceptance of its commands, then the fields of every
 * session it speaks about, after every step.
 */
function checkOf(law: string, ops: readonly Op[], fields: readonly Field[], refs = false) {
  return (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const o of trace) {
      const index = Number(o.checkpoint.slice(5));
      const seen = o.value as StepObserved;
      const want = expected.steps[index]!;
      if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, law);
      if (ops.includes(want.op)) {
        const verdict =
          differs(`${o.checkpoint} ${want.op} accepted`, law, seen.accepted, want.outcome.accepted) ??
          (!want.outcome.accepted && !want.outcome.errors!.includes(seen.error!) ? violation(`${o.checkpoint} ${want.op} error`, `${seen.error} is none of ${want.outcome.errors!.join(" | ")}`, law) : undefined) ??
          (refs && want.outcome.accepted ? differs(`${o.checkpoint} ${want.op} result`, law, seen.result, want.outcome.result) : undefined);
        if (verdict) return verdict;
      }
      const verdict =
        differs(`${o.checkpoint} sessions`, law, Object.keys(seen.sessions), Object.keys(want.sessions)) ??
        Object.entries(want.sessions).reduce<Verdict | undefined>(
          (found, [label, record]) =>
            found ?? differs(`${o.checkpoint} ${label}`, law, Object.fromEntries(fields.map((f) => [f, seen.sessions[label]![f]])), Object.fromEntries(fields.map((f) => [f, record[f]]))),
          undefined,
        );
      if (verdict) return verdict;
    }
    return pass;
  };
}

const LAWS = {
  refs: "session refs",
  attempt: "attempt ends with its session",
  times: "session times",
  schedule: "stored schedule",
  questions: "session questions",
  dates: "session dates",
};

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

describe("what session commands store and return", () => {
  oracleProperty({
    owns: [
      "lib/services/sessions.ts#scheduleSession",
      "lib/services/sessions.ts#rescheduleSession",
      "lib/services/sessions.ts#startSession",
      "lib/services/sessions.ts#completeSession",
      "lib/services/sessions.ts#cancelSession",
      "lib/services/sessions.ts#markSessionNoShow",
      "lib/services/sessions.ts#saveSessionQuestions",
    ],
    id: "session-records/refs",
    ...common,
    law: {
      statement:
        "For every accepted session command (schedule, reschedule, start, complete, cancel, no-show, save questions), the result names the session, its application, phase, candidate and position as stored; completing also names the session's exercise attempt, or null.",
      authority: AUTHORITY,
      limits: "Two applications in two positions, one phase each.",
    },
    check: checkOf(LAWS.refs, COMMANDS, [], true),
    calibrations: [
      {
        name: "a ref to the other application",
        law: LAWS.refs,
        history: { constructed: "a session rescheduled while another application's session runs" },
        corrupt: (trace) => editStep(trace, 4, (seen) => void ((seen.result as Refs).candidateId = "c2")),
      },
      {
        name: "completing without naming the attempt",
        law: LAWS.refs,
        history: { constructed: "exercise attempts in every state when the session ends" },
        corrupt: (trace) => editStep(trace, 4, (seen) => void ((seen.result as Refs).exerciseAttemptId = null)),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/sessions.ts#completeSession", "lib/services/sessions.ts#cancelSession", "lib/services/sessions.ts#markSessionNoShow"],
    id: "session-records/attempt",
    ...common,
    law: {
      statement:
        "For every completed session, its exercise attempt in progress is completed at that moment and a pending one is cancelled; an attempt the candidate already finished keeps its time; a session cancelled or marked no-show cancels its open attempt.",
      authority: AUTHORITY,
      limits: "An attempt on a session that is cancelled or a no-show exists only after an admin puts a started session back to scheduled.",
    },
    check: checkOf(LAWS.attempt, ["complete", "cancel", "noShow"], ["status", "attempt"]),
    calibrations: [
      {
        name: "a pending attempt left open",
        law: LAWS.attempt,
        history: { constructed: "exercise attempts in every state when the session ends" },
        corrupt: (trace) => editStep(trace, 8, (seen) => void (seen.sessions["app2#0"]!.attempt!.status = "pending")),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/sessions.ts#startSession", "lib/services/sessions.ts#completeSession"],
    id: "session-records/times",
    ...common,
    law: {
      statement: "For every session started, its start time is the moment of the start; for every session completed, its end time is the moment of completion.",
      authority: AUTHORITY,
      limits: "The clock is set per step, so a time is checked to the step that wrote it.",
    },
    check: checkOf(LAWS.times, ["start", "complete"], ["status", "startedAt", "endedAt"]),
    calibrations: [
      {
        name: "an end time never written",
        law: LAWS.times,
        history: { constructed: "exercise attempts in every state when the session ends" },
        corrupt: (trace) => editStep(trace, 4, (seen) => void (seen.sessions["app1#0"]!.endedAt = null)),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/sessions.ts#scheduleSession", "lib/services/sessions.ts#rescheduleSession"],
    id: "session-records/schedule",
    ...common,
    law: {
      statement:
        "For every accepted schedule, the session stores the date, length, link (an empty link is none), creator and panel asked for, with sequence 0; a panel with a missing or disabled user is refused; a reschedule is accepted only while the session is scheduled, stores the new date, length, link and panel, increments the sequence and keeps the questions; a reschedule that removes an interviewer who already has feedback on the session is refused.",
      authority: AUTHORITY,
      limits: "An interviewer has feedback on a scheduled session only after an admin puts a started session back to scheduled.",
    },
    check: checkOf(LAWS.schedule, ["schedule", "reschedule"], ["status", "at", "durationMinutes", "meetingUrl", "createdBy", "sequence", "panel", "questions"]),
    calibrations: [
      {
        name: "an empty link stored as given",
        law: LAWS.schedule,
        history: { constructed: "a session rescheduled while another application's session runs" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.sessions["app1#0"]!.meetingUrl = "")),
      },
      {
        name: "a disabled interviewer accepted",
        law: LAWS.schedule,
        history: { constructed: "panels refused" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void Object.assign(seen, { accepted: true, error: undefined })),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/sessions.ts#saveSessionQuestions"],
    id: "session-records/questions",
    ...common,
    law: {
      statement: "For every save of a session's questions: accepted only while the session is scheduled; then its questions are exactly the ones sent, in their order, with their text, origin and source.",
      authority: AUTHORITY,
      limits: "The service takes questions already checked by the action's schema; permissions are the access oracle's.",
    },
    check: checkOf(LAWS.questions, ["save"], ["questions", "ordered"]),
    calibrations: [
      {
        name: "the questions appended instead of replaced",
        law: LAWS.questions,
        history: { constructed: "questions saved, replaced and cleared" },
        corrupt: (trace) =>
          editStep(trace, 4, (seen) => void (seen.sessions["app1#0"]!.questions = [...QUESTION_SETS[2]!, ...QUESTION_SETS[1]!].map((q) => ({ text: q.text, origin: q.origin, sourceRef: q.sourceRef ?? null })))),
      },
    ],
  });
});

describe("when a session can be", () => {
  oracleProperty({
    owns: ["lib/services/sessions.ts#scheduleSession", "lib/services/sessions.ts#rescheduleSession"],
    id: "session-records/dates",
    ...common,
    law: {
      statement:
        "For every schedule or reschedule, the session is refused when its date is in the past, or when it starts before the end of another session of the same application that was not cancelled, in an earlier phase or the same one: a held interview ends when it was completed, any other (and a held one with no recorded end) at its start plus length; it may start exactly when another ends; refused, nothing changes.",
      authority:
        "Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13: the interviews of an application come one after the other and never overlap; a past date cannot be chosen; a held interview counts until its real end; the admin's corrections are an override.",
      limits: "The application's earlier phase holds one interview held and one cancelled; the clock is set per step.",
    },
    check: checkOf(LAWS.dates, ["schedule", "reschedule"], ["status", "at", "durationMinutes"]),
    calibrations: [
      {
        name: "a session scheduled during an earlier phase's interview",
        law: LAWS.dates,
        history: { constructed: "session dates" },
        corrupt: (trace) =>
          editStep(trace, 0, (seen) => {
            Object.assign(seen, { accepted: true, error: undefined });
            seen.sessions["app1#0"] = { status: "scheduled", at: WHENS[DURING_EARLIER].at, durationMinutes: 30 } as Seen;
          }),
      },
      {
        name: "a reschedule into the past",
        law: LAWS.dates,
        history: { constructed: "session dates" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void Object.assign(seen, { accepted: true, error: undefined })),
      },
    ],
  });
});

describe("reads of session-records", () => {
  oracleProperty({
    owns: [
      "lib/services/sessions.ts#scheduleSession",
      "lib/services/sessions.ts#rescheduleSession",
      "lib/services/sessions.ts#startSession",
      "lib/services/sessions.ts#completeSession",
      "lib/services/sessions.ts#cancelSession",
      "lib/services/sessions.ts#markSessionNoShow",
      "lib/services/sessions.ts#saveSessionQuestions",
    ],
    ...projectedReads({
      id: "session-records/projected-reads",
      histories,
      resolve,
      driver,
      wholeRows: { "lib/services/history.ts#rowsOf": "records every column of the rows a correction can change, so undo can restore them" },
    }),
    check: checkProjectedReads,
  });
});
