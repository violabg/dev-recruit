/**
 * This oracle owns what each user reads of an application and its sessions in
 * the dashboard: the candidate's data, the official practical info, the
 * panel's feedback and the final decision, checked on what the per-user reads
 * return (getApplicationFor, getFinalDecisionFor, getSessionPreparationFor,
 * getSessionLive). It owns lib/services/visibility.ts and those reads.
 *
 * ```ts
 * // Backend: responsible Anna; session s1 with panel [Anna, Marco]; Marco sent his feedback, Anna not yet
 * getApplicationFor("app", luca)    // → null: Luca is on no panel of the application
 * getApplicationFor("app", paolo)   // → candidate with email, no official practical info, Marco's feedback
 * getApplicationFor("app", anna)    // → official practical info; Marco's feedback hidden until Anna sends hers
 * getSessionLive("s1", marco)       // → no candidate email; Anna's feedback once she sends it
 * getFinalDecisionFor("app", paolo) // → outcome, date and author only
 * ```
 *
 * Why does the responsible not read a feedback that another responsible
 * reads? Because she sits on the panel: on a panel every participant, of any
 * role, reads the colleagues' feedback only after sending their own, while a
 * responsible off the panel reads it as it arrives. A read that decides by
 * the actor alone ("an interviewer sees less") gets this wrong both ways.
 *
 * Three relations decide every read: the responsible (the position's owner),
 * the panel of each session, and each panel member's own feedback (none,
 * draft, sent). The laws, from the decisions by Paolo Bernardini (GitHub
 * violabg), 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md, decisions 8, 9,
 * 12 and 14, with the answers of 2026-12-12):
 * Candidate: for every application, an interviewer reads it only when on the
 * panel of one of its sessions, and then only the candidate's name, the CV
 * and their own sessions; a session only when on its panel. Every
 * Responsabile and the admin read the whole application, the email, the
 * triage, the "do not contact" note, the CV evaluation and the phase
 * outcomes included; the email never reaches an interviewer.
 * Practical info: the official values are read by the position's
 * responsible and the admin only.
 * Feedback: on a panel, every member reads the colleagues' feedback (notes, checklist,
 * exercise outcome, the practical info they heard, the AI proposals they kept) only after sending their
 * own, and their own draft always; off the panel, every Responsabile and the
 * admin read it as it arrives; an old evaluation stored beside the session's
 * exercise reaches nobody, since the points live in each feedback; everyone
 * who reads the application sees who already sent. Decision: other responsibles read only the outcome, the date
 * and the author of the final decision; the reason, the notes and the
 * economic terms only the responsible and the admin; an interviewer nothing,
 * not even the decision page.
 *
 * How the oracle knows. Every sensitive value seeded in the in-memory
 * database (tests/mocks/memory-prisma.ts) carries a unique marker
 * (MK-EMAIL, MK-FB-s1-marco, …). The driver runs every read for every viewer
 * of the history and records which markers its answer holds, wherever they
 * sit, plus whether it was found, the decision's visible parts and, per
 * session, who sent and how many exercise outcomes show. The model derives
 * the same from the three relations and the decisions alone. Each law
 * compares its own markers, so a value leaked through a new field is still
 * caught.
 *
 * Limits: one application with two phases and one session each; the pages
 * themselves are not rendered (they read only these functions); the admin
 * area and the Assistant are out of scope.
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

import { getApplicationFor, getFinalDecisionFor } from "@/lib/data/applications";
import { getSessionLive, getSessionPreparationFor } from "@/lib/data/sessions";

const AUTHORITY =
  "Decisions by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: 8 (candidate data: responsibles and admin full, interviewers name and CV only for candidates of their sessions, email for responsibles and admin), 9 (official practical info: responsible and admin), 12 (independent feedback: participants read colleagues' feedback after sending their own; off the panel as it arrives), 14 (final decision: other responsibles outcome, date and author; reason, notes and terms responsible and admin; interviewers nothing). Answers of 2026-12-12: another responsible off the panel reads feedback as it arrives; triage note, do-not-contact note and CV evaluation are read by every responsible, as the position. Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: an interviewer reads their own AI proposals at once and the colleagues' after sending; off the panel, responsibles and admin read only those of the sent feedback. Decision by Paolo Bernardini (GitHub violabg), 2026-12-24: the old evaluation of a whole exercise is read no more";

// ---------------------------------------------------------------- the people

const USERS = ["anna", "paolo", "marco", "luca", "admin"] as const;
type User = (typeof USERS)[number];
/** The responsible of the position is always Anna; Paolo is another Responsabile */
const RESPONSIBLE: User = "anna";
const ACTOR: Record<User, "owner" | "interviewer" | "admin"> = {
  anna: "owner",
  paolo: "owner",
  marco: "interviewer",
  luca: "interviewer",
  admin: "admin",
};
const SESSIONS = ["s1", "s2"] as const;
type SessionId = (typeof SESSIONS)[number];
type Own = "none" | "draft" | "sent";
const OWN: Own[] = ["none", "draft", "sent"];

// ---------------------------------------------------------------- histories

type History = {
  panels: [User[], User[]];
  /** Each user's own feedback per session, by index in OWN; ignored off the panel */
  own: [number[], number[]];
  decided: boolean;
  missingRelations: boolean;
  viewers: User[];
};
type Plan = {
  panels: Record<SessionId, User[]>;
  own: Record<SessionId, Partial<Record<User, Own>>>;
  decided: boolean;
  missingRelations: boolean;
  viewers: User[];
};

const ownArbitrary = fc.array(fc.integer({ min: 0, max: 2 }), { minLength: USERS.length, maxLength: USERS.length });
const historyArbitrary: fc.Arbitrary<History> = fc.record({
  panels: fc.tuple(fc.subarray([...USERS], { minLength: 1 }), fc.subarray([...USERS], { minLength: 1 })),
  own: fc.tuple(ownArbitrary, ownArbitrary),
  decided: fc.boolean(),
  missingRelations: fc.boolean(),
  viewers: fc.subarray([...USERS], { minLength: 1 }),
});

function resolve(history: History): Plan {
  const own = (i: 0 | 1) =>
    Object.fromEntries(history.panels[i].map((user) => [user, OWN[history.own[i][USERS.indexOf(user)]!]!])) as Partial<Record<User, Own>>;
  return {
    panels: { s1: history.panels[0], s2: history.panels[1] },
    own: { s1: own(0), s2: own(1) },
    decided: history.decided,
    missingRelations: history.missingRelations,
    viewers: history.viewers,
  };
}

const ownOf = (s: Partial<Record<User, Own>>): number[] => USERS.map((u) => OWN.indexOf(s[u] ?? "none"));
const history = (
  s1: Partial<Record<User, Own>>,
  s2: Partial<Record<User, Own>>,
  viewers: User[],
  decided = false,
): History => ({
  panels: [Object.keys(s1) as User[], Object.keys(s2) as User[]],
  own: [ownOf(s1), ownOf(s2)],
  decided,
  missingRelations: false,
  viewers,
});

const constructed = [
  {
    name: "decision after nullable reasons and authors are removed",
    enters: ["decision without linked records"],
    build: (): History => ({ ...history({ marco: "sent" }, { luca: "sent" }, [...USERS], true), missingRelations: true }),
  },
  {
    name: "a panel member before and after their own feedback",
    enters: ["interviewer before own feedback", "interviewer after own feedback"],
    build: (): History => history({ marco: "draft", luca: "sent" }, { marco: "sent", luca: "sent" }, ["marco", "luca"]),
  },
  {
    name: "the responsible on the panel without her feedback",
    enters: ["responsible on the panel before own feedback", "responsible off the panel reads"],
    build: (): History => history({ anna: "none", marco: "sent" }, { marco: "sent" }, ["anna"]),
  },
  {
    name: "off the panel",
    enters: ["responsible off the panel reads", "other responsible off the panel reads", "admin off the panel reads", "interviewer off every panel"],
    build: (): History => history({ marco: "sent" }, { marco: "draft" }, ["anna", "paolo", "admin", "luca"]),
  },
  {
    name: "another responsible and the admin on the panel",
    enters: ["other responsible on the panel before own feedback", "admin on the panel before own feedback"],
    build: (): History => history({ paolo: "draft", admin: "none", marco: "sent" }, { luca: "sent" }, ["paolo", "admin"]),
  },
  {
    name: "the final decision",
    enters: ["decision read by the responsible", "decision read by another responsible", "decision read by the admin", "decision refused to an interviewer"],
    build: (): History => history({ marco: "sent" }, { luca: "none" }, ["anna", "paolo", "admin", "marco"], true),
  },
];
const STATES = [...new Set(constructed.flatMap((c) => c.enters))];
const histories = { arbitrary: historyArbitrary, states: STATES, runs: 40, fixedSeeds: [20261213], constructed };

// ---------------------------------------------------------------- markers and the seed

const SALARY = 777001;
const marker = {
  name: "MK-NAME",
  cv: "MK-CV",
  email: "MK-EMAIL",
  doNotContact: "MK-DNC",
  triage: "MK-TRIAGE",
  triageReason: "MK-TRIAGEREASON",
  evaluation: "MK-EVAL",
  phaseNote: "MK-PHASENOTE",
  official: "MK-OFFICIAL",
  decisionReason: "MK-DECREASON",
  decisionNote: "MK-DECNOTE",
  contract: "MK-CONTRACT",
  salary: "MK-SALARY",
  feedback: (s: SessionId, u: User) => `MK-FB-${s}-${u}`,
  heard: (s: SessionId, u: User) => `MK-HEARD-${s}-${u}`,
  draft: (s: SessionId, u: User) => `MK-DRAFT-${s}-${u}`,
  /** The note of a checklist item of the feedback */
  item: (s: SessionId, u: User) => `MK-ITEM-${s}-${u}`,
  draftItem: (s: SessionId, u: User) => `MK-DRAFTITEM-${s}-${u}`,
  /** The AI's proposal kept in the feedback */
  proposal: (s: SessionId, u: User) => `MK-PROPOSAL-${s}-${u}`,
  draftProposal: (s: SessionId, u: User) => `MK-DRAFTPROPOSAL-${s}-${u}`,
  /** The comment of an old evaluation of the session's exercise, read by nobody */
  exercise: (s: SessionId) => `MK-EXERCISE-${s}-comment`,
};

/** Every marker a law answers for, by law */
type Law = "candidate" | "practical info" | "feedback" | "decision";
const lawOf = (m: string): Law => {
  if (m === marker.official) return "practical info";
  if (/^MK-(FB|HEARD|ITEM|DRAFT|DRAFTITEM|PROPOSAL|DRAFTPROPOSAL|EXERCISE)-/.test(m)) return "feedback";
  if ([marker.decisionReason, marker.decisionNote, marker.contract, marker.salary].includes(m)) return "decision";
  return "candidate";
};

const T = (n: number) => new Date(Date.UTC(2026, 11, 1, 9, n));

function seed(plan: Plan) {
  const feedback = SESSIONS.flatMap((s) =>
    Object.entries(plan.own[s]).flatMap(([user, own]) =>
      own === "none"
        ? []
        : [
            {
              id: `fb-${s}-${user}`,
              sessionId: s,
              interviewerId: user,
              status: own === "sent" ? "submitted" : "draft",
              notes: own === "sent" ? marker.feedback(s, user as User) : marker.draft(s, user as User),
              exerciseOutcome: own === "sent" ? "positive" : null,
              practicalInfo: own === "sent" ? { location: marker.heard(s, user as User) } : null,
              exerciseScores: { q1: { score: 7 } },
              exerciseProposals: { q1: { score: 6, evaluation: own === "sent" ? marker.proposal(s, user as User) : marker.draftProposal(s, user as User), strengths: [], weaknesses: [] } },
              exerciseScore: 70,
              submittedAt: own === "sent" ? T(30) : null,
              createdAt: T(20),
            },
          ],
    ),
  );
  memoryPrisma.load({
    user: USERS.map((id) => ({ id, name: id, actor: ACTOR[id], role: ACTOR[id] === "admin" ? "admin" : "user", banned: false, emailVerified: true })),
    reason: [
      { id: "r-triage", label: marker.triageReason },
      { id: "r-decision", label: marker.decisionReason },
    ],
    candidate: [{ id: "c1", firstName: "Elena", lastName: marker.name, email: `${marker.email}@example.com`, resumeUrl: `${marker.cv}/cv.pdf`, doNotContact: true, doNotContactNote: marker.doNotContact }],
    position: [{ id: "pos", title: "Backend", ownerId: RESPONSIBLE, engagementType: "internal", status: "open" }],
    positionPhase: [
      { id: "p1", positionId: "pos", name: "Conoscitivo", type: "screening", order: 1 },
      { id: "p2", positionId: "pos", name: "Tecnico", type: "technical", order: 2 },
    ],
    evaluation: [
      { id: "ev", candidateId: "c1", positionId: "pos", exerciseAttemptId: null, fitScore: 7, strengths: [marker.evaluation], weaknesses: [], evaluation: null, createdAt: T(1) },
      ...SESSIONS.map((s) => ({ id: `ev-${s}`, exerciseAttemptId: `at-${s}`, exerciseScore: 80, answerEvaluations: {}, strengths: [], weaknesses: [], evaluation: marker.exercise(s), createdAt: T(25) })),
    ],
    exercise: SESSIONS.map((s, i) => ({ id: `ex-${s}`, positionPhaseId: `p${i + 1}`, title: "Prova", timeLimit: null })),
    exerciseAttempt: SESSIONS.map((s) => ({ id: `at-${s}`, exerciseId: `ex-${s}`, phaseSessionId: s, candidateId: "c1", status: "completed", token: `token-${s}`, answers: {}, codebaseStartedAt: null })),
    application: [
      {
        id: "app",
        candidateId: "c1",
        positionId: "pos",
        stage: plan.decided ? "hired" : "in_phases",
        stageChangedAt: T(2),
        createdAt: T(0),
        practicalInfo: { location: marker.official },
        triageReasonId: plan.missingRelations ? null : "r-triage",
        triageNote: marker.triage,
        triagedAt: T(1),
        triagedBy: plan.missingRelations ? null : RESPONSIBLE,
        decision: plan.decided ? "hired" : null,
        decisionReasonId: plan.decided && !plan.missingRelations ? "r-decision" : null,
        decisionNote: plan.decided ? marker.decisionNote : null,
        decisionSalary: plan.decided ? SALARY : null,
        decisionContractType: plan.decided ? marker.contract : null,
        decisionDailyRate: null,
        decisionDurationMonths: null,
        decidedAt: plan.decided ? T(40) : null,
        decidedBy: plan.decided && !plan.missingRelations ? RESPONSIBLE : null,
      },
    ],
    applicationPhase: [
      { id: "ap1", applicationId: "app", positionPhaseId: "p1", status: "advanced", outcome: "advance", reasonId: null, note: marker.phaseNote, decidedAt: T(35), decidedBy: RESPONSIBLE },
      { id: "ap2", applicationId: "app", positionPhaseId: "p2", status: "session_planned", outcome: null, reasonId: null, note: null, decidedAt: null, decidedBy: null },
    ],
    phaseSession: SESSIONS.map((s, i) => ({
      id: s,
      applicationPhaseId: `ap${i + 1}`,
      status: Object.values(plan.own[s]).includes("sent") ? "completed" : "scheduled",
      scheduledAt: T(10 + i),
      durationMinutes: 60,
      meetingUrl: null,
      sequence: 0,
      createdAt: T(5),
    })),
    sessionInterviewer: SESSIONS.flatMap((s) => plan.panels[s].map((userId) => ({ id: `${s}-${userId}`, sessionId: s, userId }))),
    sessionFeedback: feedback,
    sessionFeedbackItem: feedback.map((row) => {
      const [, s, user] = row.id.split("-") as [string, SessionId, User];
      return {
        id: `item-${row.id}`,
        feedbackId: row.id,
        source: "phase",
        sourceItemId: "check-1",
        kind: "checklist",
        text: "Verifica il CV",
        order: 0,
        checked: true,
        note: row.status === "submitted" ? marker.item(s, user) : marker.draftItem(s, user),
      };
    }),
  });
}

// ---------------------------------------------------------------- the model

/** Every read of a viewer; "ghost" reads an application and a session that do not exist */
type Read = "application" | "decision" | `preparation ${SessionId}` | `live ${SessionId}` | `ghost ${"application" | "decision" | "preparation" | "live"}`;
const READS: Read[] = ["application", "decision", "preparation s1", "preparation s2", "live s1", "live s2", "ghost application", "ghost decision", "ghost preparation", "ghost live"];

type DecisionSeen = { outcome: boolean; date: boolean; author: boolean } | null;
type SessionSeen = { submittedBy: User[]; outcomes: number };
type Seen = {
  /** The read threw instead of answering */
  crash?: string;
  found: boolean;
  markers: string[];
  /** Only for the application and decision reads that return the whole application */
  decision?: DecisionSeen;
  sessions?: Partial<Record<SessionId, SessionSeen>>;
};
type Expected = { reads: Record<string, Seen>; states: string[] };

const sorted = <V extends string>(xs: Iterable<V>): V[] => [...new Set(xs)].sort();

/** The reads of one history, from the relations and the decisions alone */
function model(plan: Plan): Expected {
  const reads: Record<string, Seen> = {};
  const states = new Set<string>();

  if (plan.decided && plan.missingRelations && plan.viewers.includes(RESPONSIBLE)) states.add("decision without linked records");
  for (const viewer of plan.viewers) {
    const actor = ACTOR[viewer];
    const responsible = viewer === RESPONSIBLE;
    const onPanel = (s: SessionId) => plan.panels[s].includes(viewer);
    const ownOf = (s: SessionId): Own => plan.own[s][viewer] ?? "none";
    const sentBy = (s: SessionId) => sorted(plan.panels[s].filter((u) => plan.own[s][u] === "sent"));
    /** Decision 12: on the panel, after one's own; off it, every Responsabile and the admin */
    const readsFeedback = (s: SessionId) => (onPanel(s) ? ownOf(s) === "sent" : actor !== "interviewer");
    const sentOf = (s: SessionId, u: User) => [marker.feedback(s, u), marker.heard(s, u), marker.item(s, u), marker.proposal(s, u)];
    const sentFeedback = (s: SessionId) => sentBy(s).flatMap((u) => sentOf(s, u));

    for (const s of SESSIONS) {
      if (onPanel(s) && actor === "interviewer") states.add(ownOf(s) === "sent" ? "interviewer after own feedback" : "interviewer before own feedback");
      if (onPanel(s) && ownOf(s) !== "sent" && sentBy(s).length > 0) {
        if (responsible) states.add("responsible on the panel before own feedback");
        if (actor === "owner" && !responsible) states.add("other responsible on the panel before own feedback");
        if (actor === "admin") states.add("admin on the panel before own feedback");
      }
      if (!onPanel(s) && sentBy(s).length > 0) {
        if (responsible) states.add("responsible off the panel reads");
        if (actor === "owner" && !responsible) states.add("other responsible off the panel reads");
        if (actor === "admin") states.add("admin off the panel reads");
      }
    }

    // the whole application: decisions 8, 9, 12, 14
    const whole = (): Seen => {
      const markers = [
        marker.name, marker.cv, marker.email, marker.doNotContact, marker.triage, ...(plan.missingRelations ? [] : [marker.triageReason]), marker.evaluation, marker.phaseNote,
        ...(responsible || actor === "admin" ? [marker.official] : []),
        ...(plan.decided && (responsible || actor === "admin") ? [...(plan.missingRelations ? [] : [marker.decisionReason]), marker.decisionNote, marker.contract, marker.salary] : []),
        ...SESSIONS.flatMap((s) => (readsFeedback(s) ? sentFeedback(s) : [])),
      ];
      return {
        found: true,
        markers: sorted(markers),
        decision: plan.decided ? { outcome: true, date: true, author: !plan.missingRelations } : null,
        sessions: Object.fromEntries(SESSIONS.map((s) => [s, { submittedBy: sentBy(s), outcomes: readsFeedback(s) ? sentBy(s).length : 0 }])),
      };
    };
    const notFound: Seen = { found: false, markers: [] };

    if (actor === "interviewer") {
      const anyPanel = SESSIONS.some(onPanel);
      if (!anyPanel) states.add("interviewer off every panel");
      reads[`${viewer} application`] = anyPanel ? { found: true, markers: [marker.name, marker.cv].sort() } : notFound;
      reads[`${viewer} decision`] = notFound;
      if (plan.decided) states.add("decision refused to an interviewer");
    } else {
      reads[`${viewer} application`] = whole();
      reads[`${viewer} decision`] = whole();
      if (plan.decided) states.add(responsible ? "decision read by the responsible" : actor === "owner" ? "decision read by another responsible" : "decision read by the admin");
    }

    for (const s of SESSIONS) {
      const opens = actor !== "interviewer" || onPanel(s);
      const candidate = [marker.name, marker.cv, ...(actor === "interviewer" ? [] : [marker.email])];
      reads[`${viewer} preparation ${s}`] = opens ? { found: true, markers: sorted(candidate) } : notFound;
      const own = ownOf(s);
      const mine = !onPanel(s) || own === "none" ? [] : own === "draft" ? [marker.draft(s, viewer), marker.draftItem(s, viewer), marker.draftProposal(s, viewer)] : sentOf(s, viewer);
      const colleagues = readsFeedback(s) ? sentFeedback(s) : [];
      reads[`${viewer} live ${s}`] = opens ? { found: true, markers: sorted([...candidate, ...mine, ...colleagues]) } : notFound;
    }
    for (const read of ["application", "decision", "preparation", "live"]) reads[`${viewer} ghost ${read}`] = notFound;
  }
  return { reads, states: [...states] };
}

// ---------------------------------------------------------------- driver

const MARKER = /MK-[A-Z]+(?:-s[12]-[a-z]+)?/g;
function markersIn(value: unknown): string[] {
  const text = JSON.stringify(value) ?? "";
  const found = new Set(text.match(MARKER) ?? []);
  if (text.includes(String(SALARY))) found.add(marker.salary);
  return sorted(found);
}

function wholeSeen(view: Record<string, unknown>): Pick<Seen, "decision" | "sessions"> {
  const decision = view.decision as { outcome?: unknown; decidedAt?: unknown; decidedByName?: unknown } | null | undefined;
  const phases = (view.phases ?? []) as { sessions: { id: SessionId; submittedBy?: User[]; exerciseOutcomeSummary?: unknown[] }[] }[];
  return {
    decision: decision ? { outcome: decision.outcome != null, date: decision.decidedAt != null, author: decision.decidedByName != null } : null,
    sessions: Object.fromEntries(
      phases.flatMap((phase) => phase.sessions.map((s) => [s.id, { submittedBy: sorted(s.submittedBy ?? []), outcomes: s.exerciseOutcomeSummary?.length ?? 0 }])),
    ),
  };
}

function seen(read: Read, value: unknown): Seen {
  // Nothing to read is null; any other empty answer is a broken read
  if (value === null) return { found: false, markers: [] };
  if (value === undefined) throw new Error("the read answered undefined");
  const view = value as Record<string, unknown>;
  const base = { found: true, markers: markersIn(value) };
  if ((read === "application" || read === "decision") && view.access !== "interviewer") return { ...base, ...wholeSeen(view) };
  return base;
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed(plan);
  for (const viewer of plan.viewers) {
    const as = { userId: viewer, actor: ACTOR[viewer] };
    for (const read of READS) {
      const [first, second] = read.split(" ") as [string, string | undefined];
      const ghost = first === "ghost";
      const kind = ghost ? second! : first;
      const app = ghost ? "ghost" : "app";
      const session = ghost ? "ghost" : second;
      try {
        const value =
          kind === "application"
            ? await getApplicationFor(app, as)
            : kind === "decision"
              ? await getFinalDecisionFor(app, as)
              : kind === "preparation"
                ? await getSessionPreparationFor(session!, as)
                : await getSessionLive(session!, as);
        observe(`${viewer} ${read}`, seen(read, value));
      } catch (error) {
        observe(`${viewer} ${read}`, { crash: String((error as Error).message ?? error), found: false, markers: [] } satisfies Seen);
      }
    }
  }
}

// ---------------------------------------------------------------- checks

const readsOf = (trace: ReadonlyArray<Observation>) => trace.map((o) => ({ checkpoint: o.checkpoint, seen: o.value as Seen }));
const only = (markers: string[], law: Law) => markers.filter((m) => lawOf(m) === law);

/** The law's markers of every read are the model's; `extra` compares the law's other parts */
const lawCheck =
  (law: Law, name: string, extra: (checkpoint: string, seen: Seen, want: Seen) => Verdict | undefined = () => undefined) =>
  (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const { checkpoint, seen: got } of readsOf(trace)) {
      // Every read owes an answer: a throw is not one, whatever it would have shown
      if (got.crash !== undefined) return violation(checkpoint, `the read threw: ${got.crash}`, name);
      const want = expected.reads[checkpoint]!;
      const verdict =
        differs(`${checkpoint} markers`, name, only(got.markers, law), only(want.markers, law)) ?? extra(checkpoint, got, want);
      if (verdict) return verdict;
    }
    return pass;
  };

const LAW_CANDIDATE = "candidate";
const LAW_PRACTICAL = "practical info";
const LAW_FEEDBACK = "feedback";
const LAW_DECISION = "decision";

const foundCheck = (decisionRead: boolean) => (checkpoint: string, got: Seen, want: Seen): Verdict | undefined =>
  checkpoint.endsWith(" decision") === decisionRead ? differs(`${checkpoint} found`, decisionRead ? LAW_DECISION : LAW_CANDIDATE, got.found, want.found) : undefined;

const feedbackExtra = (checkpoint: string, got: Seen, want: Seen): Verdict | undefined => differs(`${checkpoint} sessions`, LAW_FEEDBACK, got.sessions, want.sessions);
const decisionExtra = (checkpoint: string, got: Seen, want: Seen): Verdict | undefined =>
  foundCheck(true)(checkpoint, got, want) ?? differs(`${checkpoint} decision`, LAW_DECISION, got.decision, want.decision);

// ---------------------------------------------------------------- calibrations

const editRead = (trace: ReadonlyArray<Observation>, checkpoint: string, edit: (seen: Seen) => Seen) =>
  trace.map((o) => (o.checkpoint === checkpoint ? { ...o, value: edit(o.value as Seen) } : o));
const addMarker = (m: string) => (s: Seen): Seen => ({ ...s, markers: sorted([...s.markers, m]) });

const common = {
  histories,
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

describe("what each user reads of an application", () => {
  oracleProperty({
    ...common,
    id: "visibility/candidate",
    owns: [
      "lib/services/visibility.ts#applicationFor",
      "lib/services/visibility.ts#sessionFor",
      "lib/services/visibility.ts#seesColleagueFeedback",
      "lib/services/visibility.ts#accessOf",
      "lib/data/applications.ts#getApplicationFor",
      "lib/data/applications.ts#getFinalDecisionFor",
      "lib/data/sessions.ts#getSessionPreparationFor",
      "lib/data/sessions.ts#getSessionLive",
    ],
    law: {
      statement:
        "For every application, an interviewer reads it only when on the panel of one of its sessions, and then only the candidate's name, the CV and their own sessions; a session only when on its panel. Every Responsabile and the admin read the whole application: email, triage, the do-not-contact note, the CV evaluation and the phase outcomes. The email never reaches an interviewer.",
      authority: AUTHORITY,
      limits: "One application with two phases and one session each; the rendered pages are not judged.",
    },
    check: lawCheck("candidate", LAW_CANDIDATE, foundCheck(false)),
    calibrations: [
      {
        name: "the email reaches a panel interviewer",
        law: LAW_CANDIDATE,
        history: { constructed: "a panel member before and after their own feedback" },
        corrupt: (trace) => editRead(trace, "marco preparation s1", addMarker(marker.email)),
      },
      {
        name: "an interviewer off every panel opens the application",
        law: LAW_CANDIDATE,
        history: { constructed: "off the panel" },
        corrupt: (trace) => editRead(trace, "luca application", () => ({ found: true, markers: [marker.cv, marker.name] })),
      },
    ],
  });

  oracleProperty({
    ...common,
    id: "visibility/practical-info",
    owns: [
      "lib/services/visibility.ts#applicationFor",
      "lib/services/visibility.ts#sessionFor",
      "lib/services/visibility.ts#seesColleagueFeedback",
      "lib/services/visibility.ts#accessOf",
      "lib/data/applications.ts#getApplicationFor",
      "lib/data/applications.ts#getFinalDecisionFor",
      "lib/data/sessions.ts#getSessionPreparationFor",
      "lib/data/sessions.ts#getSessionLive",
    ],
    law: {
      statement: "For every application, the official practical info is read by the position's responsible and the admin only.",
      authority: AUTHORITY,
      limits: "What a panel member heard is part of their feedback and answers to the feedback law.",
    },
    check: lawCheck("practical info", LAW_PRACTICAL),
    calibrations: [
      {
        name: "another responsible reads the official values",
        law: LAW_PRACTICAL,
        history: { constructed: "off the panel" },
        corrupt: (trace) => editRead(trace, "paolo application", addMarker(marker.official)),
      },
    ],
  });

  oracleProperty({
    ...common,
    id: "visibility/feedback",
    owns: [
      "lib/services/visibility.ts#applicationFor",
      "lib/services/visibility.ts#sessionFor",
      "lib/services/visibility.ts#seesColleagueFeedback",
      "lib/services/visibility.ts#accessOf",
      "lib/data/applications.ts#getApplicationFor",
      "lib/data/applications.ts#getFinalDecisionFor",
      "lib/data/sessions.ts#getSessionPreparationFor",
      "lib/data/sessions.ts#getSessionLive",
    ],
    law: {
      statement:
        "For every session, a panel member of any role reads the colleagues' feedback (notes, checklist, exercise outcome and points, the AI proposals beside them, practical info heard) only after sending their own, and their own draft always; off the panel every Responsabile and the admin read it as it arrives, and an interviewer never; an old evaluation stored beside the session's exercise is read by nobody; everyone who reads the application sees who already sent.",
      authority: AUTHORITY,
      limits: "Drafts are never read by anyone but their author; every session has an exercise with an old evaluation.",
    },
    check: lawCheck("feedback", LAW_FEEDBACK, feedbackExtra),
    calibrations: [
      {
        name: "the responsible on the panel reads before her own",
        law: LAW_FEEDBACK,
        history: { constructed: "the responsible on the panel without her feedback" },
        corrupt: (trace) => editRead(trace, "anna application", addMarker(marker.feedback("s1", "marco"))),
      },
      {
        name: "the old evaluation of the exercise is read",
        law: LAW_FEEDBACK,
        history: { constructed: "the responsible on the panel without her feedback" },
        corrupt: (trace) => editRead(trace, "anna live s1", addMarker(marker.exercise("s1"))),
      },
      {
        name: "another responsible reads the proposals of a draft",
        law: LAW_FEEDBACK,
        history: { constructed: "off the panel" },
        corrupt: (trace) => editRead(trace, "paolo live s2", addMarker(marker.draftProposal("s2", "marco"))),
      },
      {
        name: "who sent is hidden",
        law: LAW_FEEDBACK,
        history: { constructed: "the responsible on the panel without her feedback" },
        corrupt: (trace) => editRead(trace, "anna application", (s) => ({ ...s, sessions: { ...s.sessions, s1: { submittedBy: [], outcomes: 0 } } })),
      },
    ],
  });

  oracleProperty({
    ...common,
    id: "visibility/decision",
    owns: [
      "lib/services/visibility.ts#applicationFor",
      "lib/services/visibility.ts#sessionFor",
      "lib/services/visibility.ts#seesColleagueFeedback",
      "lib/services/visibility.ts#accessOf",
      "lib/data/applications.ts#getApplicationFor",
      "lib/data/applications.ts#getFinalDecisionFor",
      "lib/data/sessions.ts#getSessionPreparationFor",
      "lib/data/sessions.ts#getSessionLive",
    ],
    law: {
      statement:
        "For every application with a final decision, another Responsabile reads only its outcome, date and author; the reason, the notes and the economic terms only the responsible and the admin; an interviewer reads nothing of it and is refused the decision page.",
      authority: AUTHORITY,
      limits: "One outcome (hired, with salary and contract); the other outcomes carry the same fields.",
    },
    check: lawCheck("decision", LAW_DECISION, decisionExtra),
    calibrations: [
      {
        name: "another responsible reads the reason",
        law: LAW_DECISION,
        history: { constructed: "the final decision" },
        corrupt: (trace) => editRead(trace, "paolo decision", addMarker(marker.decisionReason)),
      },
      {
        name: "an interviewer opens the decision page",
        law: LAW_DECISION,
        history: { constructed: "the final decision" },
        corrupt: (trace) => editRead(trace, "marco decision", () => ({ found: true, markers: [] })),
      },
    ],
  });
});

describe("reads of visibility", () => {
  oracleProperty({
    owns: [
      "lib/data/applications.ts#getApplicationFor",
      "lib/data/applications.ts#getFinalDecisionFor",
      "lib/data/sessions.ts#getSessionLive",
      "lib/data/sessions.ts#getSessionPreparationFor",
      "lib/services/visibility.ts#accessOf",
      "lib/services/visibility.ts#applicationFor",
      "lib/services/visibility.ts#seesColleagueFeedback",
      "lib/services/visibility.ts#sessionFor",
    ],
    ...projectedReads({ id: "visibility/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
