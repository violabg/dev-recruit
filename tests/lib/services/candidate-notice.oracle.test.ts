/**
 * This oracle owns the reminder to tell a candidate how their application
 * ended: which closed applications a responsible still finds in "Candidati da
 * avvisare", and what "Segna come avvisato" changes. It owns
 * `setCandidateNotified`, `getCandidatesToNotify` and
 * `getCandidateNotifiedAt`, checked after every step.
 *
 * ```ts
 * setCandidateNotified(anna, { applicationId: "a1", notified: true })  // → leaves the list; the application shows when
 * setCandidateNotified(anna, { applicationId: "a1", notified: false }) // → back in the list, as never told
 * setCandidateNotified(anna, { applicationId: "a2", notified: true })  // → refused while a2 is open
 * getCandidatesToNotify("anna") // → a1 again, when it was closed another way after the notice
 * ```
 *
 * Why does a candidate already told come back? A notice speaks of one
 * outcome. When an admin corrects "scartato" into "assunto", the candidate
 * knows the wrong thing: the old notice stops counting without anybody
 * clearing it, because it is older than the closure.
 *
 * Two moving parts: the notice (when the candidate was told) and the closure
 * (when the application last changed stage). A notice counts from its closure
 * on, the same instant included.
 *
 * The laws, from the guide ("Quando una candidatura si chiude, il
 * responsabile la trova in Le mie azioni (Candidati da avvisare) … Segna come
 * avvisato chiude il promemoria. Chi è segnato come Non ricontattare non
 * compare") and lib/services/candidate-notice.ts ("A notice counts for the
 * closure it follows"), adopted by Paolo Bernardini (GitHub violabg),
 * 2026-12-24. The reminder: for every history of closures, reopenings and
 * notices, a responsible's list holds exactly the closed applications of
 * their positions whose candidate may be contacted and was not told since the
 * closure, the oldest closure first; the application shows the notice's time
 * under the same rule, kept until its candidate changes. The mark: marking or unmarking is accepted only for a
 * closed application, stores or clears the time of that application alone and
 * names its candidate; a refusal changes nothing.
 *
 * How the oracle knows. The model keeps, per application, its stage, the
 * minute of its closure and the minute of its notice. The driver runs the
 * real functions on the in-memory database (tests/mocks/memory-prisma.ts)
 * with the clock under control, and after each step reads both responsibles'
 * lists, the notice shown on every application and the stored rows.
 *
 * Limits: stages are written by the driver, with the time of the change, as
 * the decision, triage and correction oracles require of the services; who
 * may mark is the access oracle's; two changes of stage never share an
 * instant, and a change of stage never shares one with an earlier notice; the
 * caches do not hold here, only what each keeps and until when is checked.
 */
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { cacheLife, cacheTag } from "next/cache";
import { describe, vi } from "vitest";
import { memoryPrisma } from "../../mocks/memory-prisma";
import { checkProjectedReads, projectedReads } from "../../mocks/projected-reads";

vi.mock("@/lib/prisma", async () => ({
  default: (await import("../../mocks/memory-prisma")).memoryPrisma.client,
}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

import { getCandidateNotifiedAt, getCandidatesToNotify } from "@/lib/data/follow-ups";
import { setCandidateNotified } from "@/lib/services/candidate-notice";
import { UserError } from "@/lib/services/user-error";

const AUTHORITY =
  'Guide, "Dopo la chiusura": "Quando una candidatura si chiude, il responsabile la trova in Le mie azioni (Candidati da avvisare) … Segna come avvisato chiude il promemoria. Chi è segnato come Non ricontattare non compare."; lib/services/candidate-notice.ts: "A notice counts for the closure it follows". Adopted as laws by Paolo Bernardini (GitHub violabg), 2026-12-24.';

const NOT_FOUND = "Candidatura non trovata";
const STILL_OPEN = "La candidatura è ancora aperta: non c'è un esito da comunicare";

// ---------------------------------------------------------------- histories

/** Seeded closures are at different minutes, in an order that is not the rows' */
const APPS = {
  a1: { candidateId: "c1", positionId: "pos1", stage: "rejected", closedAt: -10 },
  a2: { candidateId: "c2", positionId: "pos1", stage: "in_phases", closedAt: -5 },
  // Closed before a1, listed after it
  a3: { candidateId: "c3", positionId: "pos1", stage: "hired", closedAt: -20 },
  // Asked not to be contacted
  a4: { candidateId: "c4", positionId: "pos1", stage: "rejected", closedAt: -15 },
  // The same person as a1, on the other responsible's position
  a5: { candidateId: "c1", positionId: "pos2", stage: "engaged", closedAt: -8 },
} as const;
type AppId = keyof typeof APPS;
const APP_IDS = Object.keys(APPS) as AppId[];
const TARGETS = [...APP_IDS, "missing"] as const;
const POSITIONS = { pos1: { title: "Backend", ownerId: "anna" }, pos2: { title: "Frontend", ownerId: "bruno" } } as const;
const OWNERS = ["anna", "bruno"] as const;
const NAMES = { c1: "Elena Ricci", c2: "Luca Fontana", c3: "Sofia Marchetti", c4: "Dario Conti" } as const;
const DO_NOT_CONTACT = "c4";

const STAGES = ["triage", "in_phases", "hired", "engaged", "rejected"] as const;
const CLOSED: readonly string[] = ["hired", "engaged", "rejected"];
const DOES = ["mark", "unmark", ...STAGES] as const;

type Step = { app: number; does: number; at: "later" | "same instant" };
type History = { steps: Step[] };
type Command = { app: (typeof TARGETS)[number]; does: (typeof DOES)[number]; minute: number };
type Plan = { commands: Command[] };

/** A mark may fall on the instant of the step before it; a change of stage always comes later */
function resolve(history: History): Plan {
  let minute = 0;
  return {
    commands: history.steps.map((step) => {
      const does = DOES[step.does]!;
      if (step.at === "later" || (does !== "mark" && does !== "unmark")) minute++;
      return { app: TARGETS[step.app]!, does, minute };
    }),
  };
}

const s = (app: (typeof TARGETS)[number], does: (typeof DOES)[number], at: Step["at"] = "later"): Step => ({
  app: TARGETS.indexOf(app),
  does: DOES.indexOf(does),
  at,
});

const constructed = [
  {
    name: "told, then closed another way",
    enters: ["told", "closed again after the notice", "told again", "told in the instant of the closure"],
    build: (): History => ({ steps: [s("a1", "mark"), s("a1", "hired"), s("a1", "mark", "same instant"), s("a5", "mark")] }),
  },
  {
    name: "marked by mistake",
    enters: ["told", "mark taken back", "taken back without a mark"],
    build: (): History => ({ steps: [s("a3", "mark"), s("a3", "unmark"), s("a1", "unmark")] }),
  },
  {
    name: "no outcome to tell",
    enters: ["refused: open", "refused: unknown application", "closed", "reopened", "closed again after the notice"],
    build: (): History => ({
      steps: [s("a2", "mark"), s("a2", "unmark"), s("missing", "mark"), s("a2", "rejected"), s("a2", "mark"), s("a2", "in_phases"), s("a2", "unmark"), s("a2", "rejected")],
    }),
  },
  {
    name: "not to be contacted",
    enters: ["told although not to be contacted"],
    build: (): History => ({ steps: [s("a4", "mark"), s("a4", "engaged")] }),
  },
];

const histories = {
  arbitrary: fc.record({
    steps: fc.array(
      fc.record({
        app: fc.nat(TARGETS.length - 1),
        does: fc.nat(DOES.length - 1),
        at: fc.constantFrom<Step["at"][]>("later", "same instant"),
      }),
      { minLength: 1, maxLength: 10 },
    ),
  }),
  states: [...new Set(constructed.flatMap((c) => c.enters))],
  runs: 60,
  fixedSeeds: [20261224],
  constructed,
};

// ---------------------------------------------------------------- model

type Listed = { applicationId: string; candidateName: string; positionTitle: string; closedAt: number };
type World = {
  /** Per responsible, the applications in "Candidati da avvisare", in order */
  lists: Record<string, Listed[] | string>;
  /** Per application, the minute of the notice its page shows, and what expires it */
  shown: Record<string, { at: number | null; keptUntil: string[] }>;
  /** Per application, the stored stage, closure and notice */
  stored: Record<string, { stage: string; changedAt: number; notifiedAt: number | null }>;
};
type Outcome = { accepted: true; candidateId: string } | { accepted: false; error: string } | null;
type StepSeen = { outcome: Outcome; world: World };
type Expected = { steps: StepSeen[]; states: string[] };

/** Marking a notice expires the candidate; a change of stage does too (knowledge/cache_invalidation.md) */
const keptUntil = (candidateId: string) => ["hours", "candidates", `candidate-${candidateId}`];

function model(plan: Plan): Expected {
  const apps = Object.fromEntries(
    APP_IDS.map((id) => [id, { stage: APPS[id].stage as string, changedAt: APPS[id].closedAt as number, notifiedAt: null as number | null }]),
  );
  const states = new Set<string>();
  const told = (id: string) => apps[id]!.notifiedAt !== null && apps[id]!.notifiedAt >= apps[id]!.changedAt;

  const steps = plan.commands.map(({ app: id, does, minute }): StepSeen => {
    const app = apps[id];
    let outcome: Outcome = null;
    if (does !== "mark" && does !== "unmark") {
      if (app && app.stage !== does) {
        const wasClosed = CLOSED.includes(app.stage);
        if (CLOSED.includes(does)) states.add(app.notifiedAt === null ? "closed" : "closed again after the notice");
        else if (wasClosed) states.add("reopened");
        Object.assign(app, { stage: does, changedAt: minute });
      }
    } else if (!app) {
      outcome = { accepted: false, error: NOT_FOUND };
      states.add("refused: unknown application");
    } else if (!CLOSED.includes(app.stage)) {
      outcome = { accepted: false, error: STILL_OPEN };
      states.add("refused: open");
    } else {
      const { candidateId } = APPS[id as AppId];
      outcome = { accepted: true, candidateId };
      if (does === "unmark") states.add(app.notifiedAt === null ? "taken back without a mark" : "mark taken back");
      else {
        states.add(app.notifiedAt === null ? "told" : "told again");
        if (minute === app.changedAt) states.add("told in the instant of the closure");
        if (candidateId === DO_NOT_CONTACT) states.add("told although not to be contacted");
      }
      app.notifiedAt = does === "mark" ? minute : null;
    }

    const lists = Object.fromEntries(
      OWNERS.map((owner) => [
        owner,
        APP_IDS.filter((a) => POSITIONS[APPS[a].positionId].ownerId === owner)
          .filter((a) => CLOSED.includes(apps[a]!.stage) && APPS[a].candidateId !== DO_NOT_CONTACT && !told(a))
          .map((a) => ({
            applicationId: a,
            candidateName: NAMES[APPS[a].candidateId],
            positionTitle: POSITIONS[APPS[a].positionId].title,
            closedAt: apps[a]!.changedAt,
          }))
          .sort((x, y) => x.closedAt - y.closedAt),
      ]),
    );
    const shown = Object.fromEntries([
      ...APP_IDS.map((a) => [a, { at: told(a) ? apps[a]!.notifiedAt : null, keptUntil: keptUntil(APPS[a].candidateId) }]),
      ["missing", { at: null, keptUntil: keptUntil("missing") }],
    ]);
    return { outcome, world: { lists, shown, stored: structuredClone(apps) } };
  });
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const BASE = Date.UTC(2027, 0, 1);
const MINUTE = 60_000;
const timeOf = (minute: number) => new Date(BASE + minute * MINUTE);
const minuteOf = (value: Date) => (value.getTime() - BASE) / MINUTE;

function seed() {
  memoryPrisma.load({
    user: OWNERS.map((id) => ({ id, name: id, actor: "user", banned: false, emailVerified: true })),
    candidate: Object.entries(NAMES).map(([id, name]) => {
      const [firstName, lastName] = name.split(" ");
      return { id, firstName, lastName, doNotContact: id === DO_NOT_CONTACT };
    }),
    position: Object.entries(POSITIONS).map(([id, p]) => ({ id, ...p, status: "open" })),
    application: APP_IDS.map((id) => ({
      id,
      candidateId: APPS[id].candidateId,
      positionId: APPS[id].positionId,
      stage: APPS[id].stage,
      stageChangedAt: timeOf(APPS[id].closedAt),
      candidateNotifiedAt: null,
    })),
  });
}

/** The rows as the page gets them; a read that breaks is what the responsible sees too */
async function readList(owner: string): Promise<Listed[] | string> {
  try {
    return (await getCandidatesToNotify(owner)).map((row) => ({ ...row, closedAt: minuteOf(row.closedAt) }));
  } catch (error) {
    return `crashed: ${String(error)}`;
  }
}

async function readShown(id: (typeof TARGETS)[number]): Promise<World["shown"][string]> {
  vi.mocked(cacheLife).mockClear();
  vi.mocked(cacheTag).mockClear();
  let at: number | null;
  try {
    const notifiedAt = await getCandidateNotifiedAt(id, id === "missing" ? "missing" : APPS[id].candidateId);
    at = notifiedAt && minuteOf(notifiedAt);
  } catch {
    at = Number.NaN;
  }
  return { at, keptUntil: [...vi.mocked(cacheLife).mock.calls.flat(), ...vi.mocked(cacheTag).mock.calls.flat()].map(String) };
}

async function readWorld(): Promise<World> {
  const lists: World["lists"] = {};
  for (const owner of OWNERS) lists[owner] = await readList(owner);
  const shown: World["shown"] = {};
  for (const id of TARGETS) shown[id] = await readShown(id);
  const stored = Object.fromEntries(
    memoryPrisma.snapshot().application!.map((a) => [
      a.id as string,
      {
        stage: a.stage as string,
        changedAt: minuteOf(a.stageChangedAt as Date),
        notifiedAt: a.candidateNotifiedAt ? minuteOf(a.candidateNotifiedAt as Date) : null,
      },
    ]),
  );
  return { lists, shown, stored };
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    seed();
    for (const [i, { app, does, minute }] of plan.commands.entries()) {
      vi.setSystemTime(timeOf(minute));
      let outcome: (Outcome & { crash?: boolean }) | null = null;
      if (does === "mark" || does === "unmark") {
        const owner = app === "missing" ? "anna" : POSITIONS[APPS[app].positionId].ownerId;
        try {
          outcome = { accepted: true, ...(await setCandidateNotified({ userId: owner, role: "user" }, { applicationId: app, notified: does === "mark" })) };
        } catch (error) {
          outcome = { accepted: false, error: String((error as Error).message ?? error), ...(error instanceof UserError ? {} : { crash: true }) };
        }
      } else {
        const row = memoryPrisma.tables.application!.find((a) => a.id === app);
        if (row && row.stage !== does) Object.assign(row, { stage: does, stageChangedAt: new Date() });
      }
      observe(`step ${i}`, { outcome, world: await readWorld() } satisfies StepSeen);
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

const LAW_REMINDER = "who is still to be told";
const LAW_MARK = "what a mark changes";

const checkOf =
  (law: string, compare: (at: string, seen: StepSeen, want: StepSeen) => Verdict | undefined) =>
  (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const [i, want] of expected.steps.entries()) {
      const seen = trace.find((o) => o.checkpoint === `step ${i}`)?.value as StepSeen | undefined;
      if (!seen) return violation(`step ${i}`, "not observed", law);
      const verdict = compare(`step ${i}`, seen, want);
      if (verdict) return verdict;
    }
    return pass;
  };

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepSeen) => void) =>
  trace.map((o) => {
    if (o.checkpoint !== `step ${index}`) return o;
    const value = structuredClone(o.value) as StepSeen;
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

describe("the reminder to tell a candidate the outcome", () => {
  oracleProperty({
    owns: [
      "lib/services/candidate-notice.ts#setCandidateNotified",
      "lib/data/follow-ups.ts#getCandidatesToNotify",
      "lib/data/follow-ups.ts#getCandidateNotifiedAt",
    ],
    id: "candidate-notice/reminder",
    ...common,
    law: {
      statement:
        "For every history of closures, reopenings and notices, a responsible's list holds exactly the closed applications of their positions whose candidate may be contacted and was not told since the closure, the oldest closure first, each with its candidate, position and closure time; the application shows the notice's time only when the notice is not older than the last change of stage, and keeps it until the candidate changes.",
      authority: AUTHORITY,
      limits: "Two responsibles; two changes of stage never share an instant; the caches do not hold here: only their tags and life are checked.",
    },
    check: checkOf(
      LAW_REMINDER,
      (at, seen, want) =>
        differs(`${at} lists`, LAW_REMINDER, seen.world.lists, want.world.lists) ??
        differs(`${at} shown`, LAW_REMINDER, seen.world.shown, want.world.shown),
    ),
    calibrations: [
      {
        name: "an old notice hides the new outcome",
        law: LAW_REMINDER,
        history: { constructed: "told, then closed another way" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void (seen.world.lists.anna = (seen.world.lists.anna as Listed[]).filter((r) => r.applicationId !== "a1"))),
      },
      {
        name: "a person not to be contacted is listed",
        law: LAW_REMINDER,
        history: { constructed: "not to be contacted" },
        corrupt: (trace) =>
          editStep(trace, 1, (seen) => void (seen.world.lists.anna as Listed[]).push({ applicationId: "a4", candidateName: NAMES.c4, positionTitle: "Backend", closedAt: 2 })),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/candidate-notice.ts#setCandidateNotified"],
    id: "candidate-notice/mark",
    ...common,
    law: {
      statement:
        "For every history, marking a candidate as told, or taking the mark back, is accepted only for a closed application, stores the time of the mark or clears it on that application alone, and names its candidate; for an open or unknown application it is refused and nothing changes.",
      authority: AUTHORITY,
      limits: "The actor is always the position's responsible: who may mark is the access oracle's.",
    },
    check: checkOf(
      LAW_MARK,
      (at, seen, want) =>
        differs(`${at} outcome`, LAW_MARK, seen.outcome, want.outcome) ?? differs(`${at} stored`, LAW_MARK, seen.world.stored, want.world.stored),
    ),
    calibrations: [
      {
        name: "an open application marked",
        law: LAW_MARK,
        history: { constructed: "no outcome to tell" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.outcome = { accepted: true, candidateId: "c2" })),
      },
      {
        name: "the same person's other application marked too",
        law: LAW_MARK,
        history: { constructed: "told, then closed another way" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.world.stored.a5!.notifiedAt = 1)),
      },
    ],
  });
});

describe("reads of the reminder", () => {
  oracleProperty({
    owns: [
      "lib/services/candidate-notice.ts#setCandidateNotified",
      "lib/data/follow-ups.ts#getCandidatesToNotify",
      "lib/data/follow-ups.ts#getCandidateNotifiedAt",
    ],
    ...projectedReads({ id: "candidate-notice/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
