/**
 * This oracle owns how the official practical information of an application
 * (expected pay or rate, notice, availability, work mode, location) takes a
 * value an interviewer heard: the responsible of the position, or an admin,
 * imports one value at a time from a sent feedback of that application; no
 * other path copies it. It owns `importPracticalInfoValue` and
 * `updateApplicationPracticalInfo` of lib/services/applications.ts and the
 * practical information `submitFeedback` stores.
 *
 * ```ts
 * importPracticalInfoValue(db, olga, { applicationId: "app1", feedbackId: "f1", field: "noticePeriod" })
 * // → app1's notice is "1 mese" (f1's), its other official values unchanged
 * importPracticalInfoValue(db, ivo, { applicationId: "app1", feedbackId: "f1", field: "noticePeriod" })
 * // → refused: only the responsible or an admin; nothing changes
 * submitFeedback(luca, { sessionId: "s1", practicalInfo: { workMode: "remote" }, … })
 * // → luca's feedback holds it; app1's official values do not change
 * ```
 *
 * The laws, from decision 9 by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md): "Official values: read
 * and edit by responsible and admin only. Interviewers record what they
 * heard in their own feedback; the responsible compares and imports single
 * values into the official fields with confirmation. Never overwritten
 * automatically." Import: for every import, it is accepted only for the
 * position's responsible or an enabled admin, from a sent feedback of the
 * same application that holds a value for the field; then the official field
 * holds exactly that value and every other official field keeps its value;
 * refused, nothing changes. Never automatic: sending a feedback, or saving
 * its draft, never changes the official values; the responsible's own edit
 * stores exactly the values entered.
 *
 * How the oracle knows. The model keeps the official values of each
 * application and the values of each feedback; the driver runs the real
 * services on the in-memory database (tests/mocks/memory-prisma.ts) and
 * reads both after every step.
 *
 * Limits: the confirmation the dashboard asks before an import is not
 * driven; the values come from the practical information schema.
 */
import { oracleProperty, differs, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/prisma", async () => ({
  default: (await import("../../mocks/memory-prisma")).memoryPrisma.client,
}));

import {
  IMPORT_NOT_FOUND_MESSAGE,
  IMPORT_NO_VALUE_MESSAGE,
  importPracticalInfoValue,
  updateApplicationPracticalInfo,
} from "@/lib/services/applications";
import { ORGANIZER_MESSAGE } from "@/lib/services/access";
import { submitFeedback } from "@/lib/services/session-feedback";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  'Decision 9 by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: "Official values: read and edit by responsible and admin only. Interviewers record what they heard in their own feedback; the responsible compares and imports single values into the official fields with confirmation. Never overwritten automatically."';

const SESSION_EXPIRED = "Sessione scaduta. Accedi di nuovo per continuare.";

// ---------------------------------------------------------------- the seed

const FIELDS = ["expectedCompensation", "noticePeriod", "availableFrom", "workMode", "location"] as const;
type Field = (typeof FIELDS)[number];
type Info = Partial<Record<Field, string | number>>;

const USERS = {
  olga: { actor: "owner", banned: false },
  piero: { actor: "owner", banned: false },
  ada: { actor: "admin", banned: false },
  ivo: { actor: "interviewer", banned: false },
  luca: { actor: "interviewer", banned: false },
  bina: { actor: "admin", banned: true },
} as const;
type UserId = keyof typeof USERS;
const ACTORS = Object.keys(USERS) as UserId[];

/** app1 is Olga's, app2 Piero's; every feedback names its session's application */
const APPLICATIONS = { app1: { positionId: "pos1", ownerId: "olga" }, app2: { positionId: "pos2", ownerId: "piero" } } as const;
type AppId = keyof typeof APPLICATIONS;
const APP_IDS = Object.keys(APPLICATIONS) as AppId[];
const OFFICIAL: Record<AppId, Info | null> = {
  app1: { expectedCompensation: 38000, location: "Milano" },
  app2: null,
};
const FEEDBACK = {
  f1: { sessionId: "s1", applicationId: "app1", interviewerId: "ivo", submitted: true, info: { expectedCompensation: 42000, noticePeriod: "1 mese", workMode: "hybrid" } as Info },
  f2: { sessionId: "s1", applicationId: "app1", interviewerId: "luca", submitted: false, info: null as Info | null },
  f3: { sessionId: "s2", applicationId: "app2", interviewerId: "ivo", submitted: true, info: { workMode: "remote", availableFrom: "2027-02-01", location: "Torino" } as Info },
  f4: { sessionId: "s2", applicationId: "app2", interviewerId: "luca", submitted: false, info: { noticePeriod: "2 mesi" } as Info },
} as const;
type FeedbackId = keyof typeof FEEDBACK;
const FEEDBACK_IDS = Object.keys(FEEDBACK) as FeedbackId[];

const ENTERED: Info[] = [
  { expectedCompensation: 45000, noticePeriod: "Subito" },
  { workMode: "onsite", location: "Roma", availableFrom: "2027-01-10" },
  {},
];

// ---------------------------------------------------------------- histories

const KINDS = ["import", "edit", "submit"] as const;
type Kind = (typeof KINDS)[number];
type Step = { kind: number; actor: number; app: number; feedback: number; field: number; entered: number };
type History = { steps: Step[] };

const historyArbitrary = fc.record({
  steps: fc.array(
    fc.record({
      kind: fc.integer({ min: 0, max: KINDS.length - 1 }),
      actor: fc.integer({ min: 0, max: ACTORS.length - 1 }),
      app: fc.integer({ min: 0, max: APP_IDS.length }),
      feedback: fc.integer({ min: 0, max: FEEDBACK_IDS.length }),
      field: fc.integer({ min: 0, max: FIELDS.length - 1 }),
      entered: fc.integer({ min: 0, max: ENTERED.length - 1 }),
    }),
    { minLength: 1, maxLength: 8 },
  ),
});

type Command = { kind: Kind; actor: UserId; applicationId: string; feedbackId: string; field: Field; entered: Info };
type Plan = { history: History; commands: Command[] };

function resolve(history: History): Plan {
  return {
    history,
    commands: history.steps.map((step) => ({
      kind: KINDS[step.kind]!,
      actor: ACTORS[step.actor]!,
      applicationId: APP_IDS[step.app] ?? "missing-app",
      feedbackId: FEEDBACK_IDS[step.feedback] ?? "missing-feedback",
      field: FIELDS[step.field]!,
      entered: ENTERED[step.entered]!,
    })),
  };
}

const s = (kind: Kind, actor: UserId, app: number, feedback: number, field: Field, entered = 0): Step => ({
  kind: KINDS.indexOf(kind),
  actor: ACTORS.indexOf(actor),
  app,
  feedback,
  field: FIELDS.indexOf(field),
  entered,
});

const constructed = [
  {
    name: "values imported one by one",
    enters: ["value imported by the responsible", "value imported by an admin", "official field replaced", "empty official values filled"],
    build: (): History => ({ steps: [s("import", "olga", 0, 0, "noticePeriod"), s("import", "olga", 0, 0, "expectedCompensation"), s("import", "ada", 1, 2, "workMode")] }),
  },
  {
    name: "imports refused",
    enters: ["import refused to someone else", "import refused: feedback not sent", "import refused: feedback of another application", "import refused: no value", "import refused to a disabled user", "unknown id refused"],
    build: (): History => ({
      steps: [
        s("import", "ivo", 0, 0, "noticePeriod"),
        s("import", "piero", 0, 0, "noticePeriod"),
        s("import", "piero", 1, 3, "noticePeriod"),
        s("import", "olga", 0, 2, "workMode"),
        s("import", "olga", 0, 0, "location"),
        s("import", "bina", 0, 0, "noticePeriod"),
        s("import", "olga", 0, 4, "noticePeriod"),
        s("import", "olga", 2, 0, "noticePeriod"),
      ],
    }),
  },
  {
    name: "sent feedback does not overwrite",
    enters: ["feedback sent with practical information", "official values edited"],
    build: (): History => ({ steps: [s("submit", "luca", 0, 1, "workMode", 1), s("import", "olga", 0, 1, "workMode"), s("edit", "olga", 0, 0, "workMode", 0), s("edit", "ivo", 0, 0, "workMode", 1)] }),
  },
  {
    name: "feedback sent without practical information",
    enters: ["feedback sent without practical information", "import refused: no value", "official values edited"],
    build: (): History => ({ steps: [s("submit", "luca", 0, 1, "workMode", 2), s("import", "olga", 0, 1, "workMode"), s("edit", "piero", 1, 0, "workMode", 1)] }),
  },
];

const STATES = [...new Set(constructed.flatMap((c) => c.enters))];
const histories = { arbitrary: historyArbitrary, states: STATES, runs: 80, fixedSeeds: [20261213], constructed };

// ---------------------------------------------------------------- model

type Tables = { official: Record<AppId, Info | null>; feedback: Record<FeedbackId, { submitted: boolean; info: Info | null }> };
type StepExpected = { accepted: boolean; error?: string; refs?: Record<string, string>; tables: Tables };
type Expected = { steps: StepExpected[]; states: string[] };

const canAct = (actor: UserId, app: AppId) => USERS[actor].actor === "admin" || APPLICATIONS[app].ownerId === actor;

function model(plan: Plan): Expected {
  const tables: Tables = {
    official: structuredClone(OFFICIAL),
    feedback: Object.fromEntries(FEEDBACK_IDS.map((id) => [id, { submitted: FEEDBACK[id].submitted, info: structuredClone(FEEDBACK[id].info) }])) as Tables["feedback"],
  };
  const states = new Set<string>();
  const steps: StepExpected[] = [];

  for (const c of plan.commands) {
    let error: string | undefined;
    const app = c.applicationId as AppId;
    if (c.kind === "submit") {
      // The actor sends their own feedback of the chosen feedback's session
      const sessionId = FEEDBACK[c.feedbackId as FeedbackId]?.sessionId;
      const own = FEEDBACK_IDS.find((id) => FEEDBACK[id].sessionId === sessionId && FEEDBACK[id].interviewerId === c.actor);
      if (USERS[c.actor].banned || !own || tables.feedback[own].submitted) error = "skip";
      else {
        tables.feedback[own] = { submitted: true, info: Object.keys(c.entered).length ? { ...c.entered } : null };
        states.add(Object.keys(c.entered).length ? "feedback sent with practical information" : "feedback sent without practical information");
      }
    } else if (!(app in APPLICATIONS)) error = "Candidatura non trovata";
    else if (USERS[c.actor].banned) error = SESSION_EXPIRED;
    else if (!canAct(c.actor, app)) error = ORGANIZER_MESSAGE;
    else if (c.kind === "edit") {
      tables.official[app] = { ...c.entered };
      states.add("official values edited");
    } else {
      const fb = FEEDBACK[c.feedbackId as FeedbackId];
      const row = tables.feedback[c.feedbackId as FeedbackId];
      if (!fb || fb.applicationId !== app || !row.submitted) {
        error = IMPORT_NOT_FOUND_MESSAGE;
        if (!fb) states.add("unknown id refused");
        else if (fb.applicationId !== app) states.add("import refused: feedback of another application");
        else states.add("import refused: feedback not sent");
      } else if (row.info?.[c.field] === undefined) {
        error = IMPORT_NO_VALUE_MESSAGE;
        states.add("import refused: no value");
      } else {
        const before = tables.official[app];
        if (!before) states.add("empty official values filled");
        else if (before[c.field] !== undefined && before[c.field] !== row.info[c.field]) states.add("official field replaced");
        tables.official[app] = { ...before, [c.field]: row.info[c.field] };
        states.add(USERS[c.actor].actor === "admin" ? "value imported by an admin" : "value imported by the responsible");
      }
    }
    if (error === ORGANIZER_MESSAGE && c.kind === "import") states.add("import refused to someone else");
    if (error === SESSION_EXPIRED && c.kind === "import") states.add("import refused to a disabled user");
    if (error === "Candidatura non trovata") states.add("unknown id refused");
    const refs = !error && c.kind !== "submit" ? { applicationId: app, candidateId: `c${APP_IDS.indexOf(app) + 1}`, positionId: APPLICATIONS[app].positionId } : undefined;
    steps.push(error === "skip" ? { accepted: false, error, tables: structuredClone(tables) } : { accepted: !error, ...(error ? { error } : {}), ...(refs ? { refs } : {}), tables: structuredClone(tables) });
  }
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const json = (info: Info | null) => (info === null ? null : info);

function seed() {
  memoryPrisma.load({
    user: ACTORS.map((id) => ({ id, name: id, actor: USERS[id].actor, banned: USERS[id].banned, emailVerified: true })),
    candidate: [{ id: "c1", firstName: "Carla", lastName: "Neri" }, { id: "c2", firstName: "Dario", lastName: "Riva" }],
    position: APP_IDS.map((app) => ({ id: APPLICATIONS[app].positionId, title: app, ownerId: APPLICATIONS[app].ownerId, engagementType: "internal", status: "open" })),
    positionPhase: APP_IDS.map((app, i) => ({ id: `p${i + 1}`, positionId: APPLICATIONS[app].positionId, name: "Tecnico", type: "technical", order: 1 })),
    application: APP_IDS.map((app, i) => ({ id: app, candidateId: `c${i + 1}`, positionId: APPLICATIONS[app].positionId, stage: "in_phases", decision: null, practicalInfo: json(OFFICIAL[app]), createdAt: new Date(i) })),
    applicationPhase: APP_IDS.map((app, i) => ({ id: `ap${i + 1}`, applicationId: app, positionPhaseId: `p${i + 1}`, status: "session_planned" })),
    phaseSession: APP_IDS.map((_, i) => ({ id: `s${i + 1}`, applicationPhaseId: `ap${i + 1}`, scheduledAt: new Date(0), durationMinutes: 60, status: "completed", sequence: 0, meetingUrl: null, startedAt: new Date(0), endedAt: new Date(1), createdAt: new Date(0) })),
    sessionInterviewer: APP_IDS.flatMap((_, i) => ["ivo", "luca"].map((userId) => ({ id: `s${i + 1}-${userId}`, sessionId: `s${i + 1}`, userId }))),
    sessionFeedback: FEEDBACK_IDS.map((id) => {
      const fb = FEEDBACK[id];
      return { id, sessionId: fb.sessionId, interviewerId: fb.interviewerId, status: fb.submitted ? "submitted" : "draft", notes: null, exerciseOutcome: null, practicalInfo: json(fb.info), submittedAt: fb.submitted ? new Date(0) : null, createdAt: new Date(0) };
    }),
  });
}

const clean = (value: unknown): Info | null => {
  if (value === null || value === undefined) return null;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined && v !== null);
  return Object.fromEntries(entries) as Info;
};

function readTables(): Tables {
  const db = memoryPrisma.snapshot();
  return {
    official: Object.fromEntries(APP_IDS.map((app) => [app, clean(db.application!.find((r) => r.id === app)!.practicalInfo)])) as Tables["official"],
    feedback: Object.fromEntries(
      FEEDBACK_IDS.map((id) => {
        const row = db.sessionFeedback!.find((r) => r.id === id)!;
        return [id, { submitted: row.status === "submitted", info: clean(row.practicalInfo) }];
      }),
    ) as Tables["feedback"],
  };
}

const db = memoryPrisma.client as unknown as Parameters<typeof importPracticalInfoValue>[0];
const actorOf = (id: UserId) => ({ userId: id, role: USERS[id].actor === "admin" ? ("admin" as const) : ("user" as const) });

async function run(c: Command): Promise<unknown> {
  switch (c.kind) {
    case "import":
      return importPracticalInfoValue(db, actorOf(c.actor), { applicationId: c.applicationId, feedbackId: c.feedbackId, field: c.field });
    case "edit":
      return updateApplicationPracticalInfo(actorOf(c.actor), { applicationId: c.applicationId, practicalInfo: c.entered as never });
    case "submit": {
      const fb = FEEDBACK[c.feedbackId as FeedbackId];
      return submitFeedback(actorOf(c.actor), { sessionId: fb?.sessionId ?? "missing", opinion: "yes", notes: "Bene", practicalInfo: Object.keys(c.entered).length ? c.entered : undefined, items: [] } as never);
    }
  }
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; refs?: unknown; tables: Tables };

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed();
  for (const [i, c] of plan.commands.entries()) {
    let outcome: Omit<StepObserved, "tables">;
    try {
      const result = await run(c);
      outcome = { accepted: true, ...(c.kind === "submit" ? {} : { refs: { ...(result as object) } }) };
    } catch (error) {
      outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
    }
    observe(`step ${i}`, { ...outcome, tables: readTables() });
  }
}

// ---------------------------------------------------------------- checks

const stepsOf = (trace: ReadonlyArray<Observation>) =>
  trace.filter((o) => o.checkpoint.startsWith("step ")).map((o) => ({ checkpoint: o.checkpoint, index: Number(o.checkpoint.slice(5)), seen: o.value as StepObserved }));

const LAW_IMPORT = "import";
function checkImport(plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_IMPORT);
    const kind = plan.commands[index]!.kind;
    const verdict =
      (kind === "submit"
        ? undefined
        : differs(`${checkpoint} accepted`, LAW_IMPORT, seen.accepted, want.accepted) ??
          differs(`${checkpoint} error`, LAW_IMPORT, seen.error, want.error) ??
          differs(`${checkpoint} refs`, LAW_IMPORT, seen.refs, want.refs)) ??
      differs(`${checkpoint} official`, LAW_IMPORT, seen.tables.official, want.tables.official);
    if (verdict) return verdict;
  }
  return pass;
}

const LAW_NEVER_AUTOMATIC = "never automatic";
function checkFeedback(plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict {
  for (const { checkpoint, index, seen } of stepsOf(trace)) {
    const want = expected.steps[index]!;
    if (seen.crash) return violation(checkpoint, `crashed: ${seen.error}`, LAW_NEVER_AUTOMATIC);
    const verdict =
      (plan.commands[index]!.kind === "submit" && want.error !== "skip" ? differs(`${checkpoint} accepted`, LAW_NEVER_AUTOMATIC, seen.accepted, want.accepted) : undefined) ??
      differs(`${checkpoint} feedback`, LAW_NEVER_AUTOMATIC, seen.tables.feedback, want.tables.feedback) ??
      differs(`${checkpoint} official`, LAW_NEVER_AUTOMATIC, seen.tables.official, want.tables.official);
    if (verdict) return verdict;
  }
  return pass;
}

// ---------------------------------------------------------------- calibrations

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(structuredClone(o.value) as StepObserved) } : o));

const common = { histories, resolve, model: (plan: Plan) => model(plan), reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states, driver };

describe("official practical information", () => {
  oracleProperty({
    ...common,
    owns: ["lib/services/applications.ts#importPracticalInfoValue", "lib/services/applications.ts#updateApplicationPracticalInfo"],
    id: "practical-import/import",
    law: {
      statement:
        "For every import of a practical value: accepted only for the position's responsible or an enabled admin, from a sent feedback of the same application that holds a value for the field; then that official field holds exactly that value and every other official field keeps its value; refused, nothing changes. The responsible's own edit stores exactly the values entered. Accepted, both return the ids of the application, its candidate and its position (the caches the action refreshes).",
      authority: AUTHORITY,
      limits: "The confirmation the dashboard asks before an import is not driven.",
    },
    check: checkImport,
    calibrations: [
      {
        name: "the whole feedback copied",
        law: LAW_IMPORT,
        history: { constructed: "values imported one by one" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, tables: { ...seen.tables, official: { ...seen.tables.official, app1: { ...seen.tables.official.app1, workMode: "hybrid", expectedCompensation: 42000 } } } })),
      },
      {
        name: "an interviewer imports",
        law: LAW_IMPORT,
        history: { constructed: "imports refused" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, accepted: true, error: undefined })),
      },
    ],
  });

  oracleProperty({
    ...common,
    owns: ["lib/services/session-feedback.ts#submitFeedback"],
    id: "practical-import/never-automatic",
    law: {
      statement:
        "For every feedback an interviewer sends, it holds the practical values they entered, and the application's official values do not change.",
      authority: AUTHORITY,
      limits: "The feedback's other contents and the phase status are judged by the whole-turn oracle.",
    },
    check: checkFeedback,
    calibrations: [
      {
        name: "sending copies into the official values",
        law: LAW_NEVER_AUTOMATIC,
        history: { constructed: "sent feedback does not overwrite" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, tables: { ...seen.tables, official: { ...seen.tables.official, app1: { ...seen.tables.official.app1, workMode: "onsite" } } } })),
      },
    ],
  });
});

describe("reads of practical-import", () => {
  oracleProperty({
    owns: [
      "lib/services/applications.ts#importPracticalInfoValue",
      "lib/services/applications.ts#updateApplicationPracticalInfo",
      "lib/services/session-feedback.ts#submitFeedback",
    ],
    ...projectedReads({ id: "practical-import/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
