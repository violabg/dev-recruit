/**
 * This oracle owns who may write selection data: for every guarded
 * write service, the verdict (accepted or refused) given the
 * user's actor and their relation to the position, the phase and the
 * session, and that a refusal writes nothing. It owns lib/services/access.ts
 * and the guarded writes listed in each property's `owns`.
 *
 * ```ts
 * // Backend: responsible Anna; session s1 with panel [Marco]; phase p1 with default interviewers [Marco]
 * updatePosition(paolo, "pos", { ownerId: "paolo", … }) // → refused: Paolo is responsible of another position
 * updatePosition(anna, "pos", { ownerId: "paolo", … })  // → accepted; from now on Paolo organizes, Anna is refused
 * savePhasePreparation(marco, { positionPhaseId: "p1", interviewerIds: ["marco"], … }) // → accepted: Marco prepares p1
 * savePhasePreparation(marco, { …, interviewerIds: ["marco", "luca"] })                  // → refused: only the responsible picks them
 * startSession(anna, { sessionId: "s1" })   // → refused: Anna is not on the panel
 * deletePreset(anna, "pr1")                 // → refused: admin only
 * ```
 *
 * Why does a verdict change in the middle of a history? The relations move:
 * the responsible transfers the position, a reschedule changes the panel, a
 * saved preparation changes the default interviewers. A guard that reads a
 * stale relation, or the wrong one (the phase's default interviewers where
 * the session's panel counts), keeps answering for the people who used to
 * hold the role.
 *
 * Three relations decide every verdict: the responsible (the position's
 * owner), the panel (the session's interviewers) and the defaults (the
 * phase's default interviewers). The admin is the user whose actor is
 * "admin". The laws, from the decisions by Paolo Bernardini (GitHub violabg),
 * 2026-12-12 (next-steps/PERMISSIONS_DECISIONS.md, decisions 1-3, 7, 9-11,
 * 15 and the answers to the block-1 questions):
 * Organizer: for every edit, status change or deletion of the position, change
 * of its responsible, change to its path (add, rename, remove, reorder
 * phases), change of a phase's default interviewers, edit of the official
 * practical info, marking the candidate as told the outcome (decision of
 * 2026-12-23), and scheduling, rescheduling or cancelling of a session,
 * the service accepts if and only if the user is the responsible or an
 * admin. Preparer: for every save of a phase preparation that keeps its
 * default interviewers, and every create, edit or detach of the exercise of a
 * phase (its questions included), the service accepts if and only if the user
 * is the responsible, a default interviewer of that phase or an admin; an
 * exercise in the library (no phase), the responsible or an admin; the
 * personal questions of a session, the responsible, its panel or an admin.
 * Conductor: starting, completing and opening the exercise of a session are
 * accepted if and only if the user is on the panel or an admin (the
 * responsible too only when on the panel); "no-show" also the responsible.
 * Admin only: deleting an exercise, editing or deleting a preset, editing,
 * deleting or reordering reference data are accepted if and only if the user
 * is an admin, while creating a preset or a reference datum is open to every
 * user who is not banned. A banned user is refused every write (the comment of
 * assertActorEnabled). Refusal writes nothing: every refused write is a
 * UserError (never a crash) and leaves every row as it was.
 *
 * How the oracle knows. The model replays the history's steps on the three
 * relations, from the decisions alone, and gives each step's verdict. The
 * driver runs the real services on the in-memory database
 * (tests/mocks/memory-prisma.ts). A step that changes a relation (transfer,
 * reschedule, new defaults) is kept when accepted; every other step runs on
 * a copy that is thrown away, after the driver puts the session or the
 * position in the state the operation needs (a scheduled session to start,
 * a running one to complete, no application to delete the position), so the
 * verdict depends only on who asks. The check compares each step's verdict
 * with the model and, for a refusal, the whole database before and after.
 *
 * Limits: one position with two phases and one session; the AI generation
 * actions (which only propose, never write), feedback, decisions and the
 * admin area are judged elsewhere or not here; candidate edits and adding
 * an application to another position are guarded in their server actions.
 * What an accepted write stores is judged by the
 * whole-turn and admin-corrections oracles, not here.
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

import { savePhasePreparation } from "@/lib/services/phase-preparations";
import { updateApplicationPracticalInfo } from "@/lib/services/applications";
import { setCandidateNotified } from "@/lib/services/candidate-notice";
import { deleteExercise, detachExerciseFromPhase, saveExercise } from "@/lib/services/exercises";
import { addPositionPhase, removePositionPhase, reorderPositionPhases, updatePositionPhase } from "@/lib/services/position-phases";
import { deletePosition, updatePosition, updatePositionStatus } from "@/lib/services/positions";
import { createPreset, deletePreset, updatePreset } from "@/lib/services/presets";
import { removeQuestionFromExercise } from "@/lib/services/questions";
import { createReferenceData, deleteReferenceData, reorderReferenceData, updateReferenceData } from "@/lib/services/reference-data";
import { openSessionExercise } from "@/lib/services/session-exercises";
import {
  cancelSession,
  completeSession,
  markSessionNoShow,
  rescheduleSession,
  saveSessionQuestions,
  scheduleSession,
  startSession,
} from "@/lib/services/sessions";
import { UserError } from "@/lib/services/user-error";
import { createPresetSchema } from "@/lib/schemas";

const AUTHORITY =
  "Decisions by Paolo Bernardini (GitHub violabg), 2026-12-12, next-steps/PERMISSIONS_DECISIONS.md: 1-3 (personal questions: responsible, panel, admin; same check on every path), 7 (position edits and transfers: responsible and admin), 9 (official practical info: responsible and admin), 10 (path and default interviewers: responsible and admin; phase preparation also its default interviewers), 11 (sessions: responsible and admin organize, panel and admin conduct, no-show also the responsible), 15 (permanent deletions and edits of presets and reference data: admin only; creating them: everyone); answers of the same day: a save that changes the default interviewers is refused whole to a default interviewer, deleting a draft position is the responsible's or the admin's; 2026-12-23: the outcome told to the candidate is marked by the responsible or an admin. The comment of assertActorEnabled (lib/services/actor.ts): a missing, unverified or banned user is refused";

// ---------------------------------------------------------------- the people

/** Actor of each seeded user: the model's own copy of who is what */
const USERS = ["anna", "paolo", "marco", "luca", "admin", "ex", "nv"] as const;
type User = (typeof USERS)[number];
const ACTOR: Record<User, "owner" | "interviewer" | "admin"> = {
  anna: "owner",
  paolo: "owner",
  marco: "interviewer",
  luca: "interviewer",
  admin: "admin",
  ex: "owner",
  nv: "admin",
};
/** A banned Responsabile: the comment of assertActorEnabled (lib/services/actor.ts) refuses a banned user everything */
const BANNED: User = "ex";
/** An Amministratore whose email is not verified: refused everything like a banned user */
const UNVERIFIED: User = "nv";
const DISABLED: ReadonlyArray<User> = [BANNED, UNVERIFIED];
/** Who can sit on a panel or be a default interviewer: every enabled user */
const ACTIVE = USERS.filter((u) => !DISABLED.includes(u));
/** Who can hold the position: a Responsabile or an Amministratore */
const ELIGIBLE = ["anna", "paolo", "admin"] as const;

// ---------------------------------------------------------------- histories

/** The law each operation answers to; `keeps` marks the steps that change a relation */
const OPS = {
  editPosition: { law: "organizer" },
  transfer: { law: "organizer", keeps: true },
  closePosition: { law: "organizer" },
  deletePosition: { law: "organizer" },
  addPhase: { law: "organizer" },
  renamePhase: { law: "organizer" },
  removePhase: { law: "organizer" },
  reorderPhases: { law: "organizer" },
  setDefaults: { law: "organizer", keeps: true },
  practicalInfo: { law: "organizer" },
  notifyOutcome: { law: "organizer" },
  schedule: { law: "organizer" },
  reschedule: { law: "organizer", keeps: true },
  cancel: { law: "organizer" },
  preparePhase: { law: "preparer" },
  editExercise: { law: "preparer" },
  editLibraryExercise: { law: "preparer" },
  createExercise: { law: "preparer" },
  detachExercise: { law: "preparer" },
  removeQuestion: { law: "preparer" },
  sessionQuestions: { law: "preparer" },
  start: { law: "conductor" },
  complete: { law: "conductor" },
  openExercise: { law: "conductor" },
  noShow: { law: "conductor" },
  deleteExercise: { law: "admin" },
  updatePreset: { law: "admin" },
  deletePreset: { law: "admin" },
  updateReference: { law: "admin" },
  deleteReference: { law: "admin" },
  reorderReference: { law: "admin" },
  createPreset: { law: "admin" },
  createReference: { law: "admin" },
} as const satisfies Record<string, { law: Law; keeps?: boolean }>;
type Op = keyof typeof OPS;
type Law = "organizer" | "preparer" | "conductor" | "admin";
const OP_NAMES = Object.keys(OPS) as Op[];

/**
 * `users` is the argument of the steps that take a set of people: the new
 * panel (empty means only the asking user) or the new default interviewers.
 * `to` picks the new responsible of a transfer.
 */
type Step = { op: number; who: number; users: User[]; to: number };
type History = { owner: number; panel: User[]; defaults: User[]; steps: Step[] };

const stepArbitrary = fc.record({
  op: fc.integer({ min: 0, max: OP_NAMES.length - 1 }),
  who: fc.integer({ min: 0, max: USERS.length - 1 }),
  users: fc.subarray(ACTIVE),
  to: fc.integer({ min: 0, max: ELIGIBLE.length - 1 }),
});
const historyArbitrary = fc.record({
  owner: fc.integer({ min: 0, max: 1 }),
  panel: fc.subarray(ACTIVE, { minLength: 1 }),
  defaults: fc.subarray(ACTIVE),
  steps: fc.array(stepArbitrary, { minLength: 1, maxLength: 8 }),
});

type Action = { op: Op; who: User; users: User[]; to: User };
type Plan = { owner: User; panel: User[]; defaults: User[]; actions: Action[] };

function resolve(history: History): Plan {
  return {
    owner: ELIGIBLE[history.owner]!,
    panel: history.panel,
    defaults: history.defaults,
    actions: history.steps.map((step) => {
      const who = USERS[step.who]!;
      const op = OP_NAMES[step.op]!;
      const users = op === "reschedule" && step.users.length === 0 ? [who] : step.users;
      return { op, who, users, to: ELIGIBLE[step.to]! };
    }),
  };
}

const at = (op: Op, who: User, rest: Partial<Step> = {}): Step => ({
  op: OP_NAMES.indexOf(op),
  who: USERS.indexOf(who),
  users: [],
  to: 0,
  ...rest,
});
const base = (steps: Step[], rest: Partial<History> = {}): History => ({ owner: 0, panel: ["marco"], defaults: ["marco"], steps, ...rest });

const constructed = [
  {
    name: "transfer, then the old responsible organizes",
    enters: ["old responsible refused after a transfer", "new responsible organizes after a transfer"],
    build: (): History => base([at("transfer", "anna", { to: 1 }), at("closePosition", "anna"), at("addPhase", "paolo"), at("notifyOutcome", "anna"), at("notifyOutcome", "paolo")]),
  },
  {
    name: "responsible on and off the panel",
    enters: ["responsible off the panel refused to conduct", "responsible on the panel conducts", "responsible marks a no-show off the panel"],
    build: (): History => base([at("start", "anna"), at("noShow", "anna"), at("reschedule", "anna", { users: ["anna", "marco"] }), at("start", "anna")]),
  },
  {
    name: "an interviewer leaves the panel",
    enters: ["interviewer removed from the panel refused", "interviewer on the panel conducts"],
    build: (): History => base([at("complete", "marco"), at("reschedule", "admin", { users: ["luca"] }), at("openExercise", "marco"), at("sessionQuestions", "luca")]),
  },
  {
    name: "default interviewer prepares, cannot pick the defaults",
    enters: ["default interviewer prepares the phase", "default interviewer refused to change the defaults", "phase without defaults refused to an interviewer"],
    build: (): History => base([at("preparePhase", "marco"), at("setDefaults", "marco", { users: ["marco", "luca"] }), at("editExercise", "marco"), at("createExercise", "marco")]),
  },
  {
    name: "defaults changed by the responsible",
    enters: ["new default interviewer prepares", "old default interviewer refused"],
    build: (): History => base([at("setDefaults", "anna", { users: ["luca"] }), at("removeQuestion", "luca"), at("detachExercise", "marco")]),
  },
  {
    name: "another responsible and the interviewers organize",
    enters: ["other responsible refused", "interviewer refused to organize"],
    build: (): History => base([at("editPosition", "paolo"), at("practicalInfo", "marco"), at("schedule", "luca"), at("reorderPhases", "paolo"), at("renamePhase", "marco"), at("removePhase", "luca"), at("cancel", "marco"), at("deletePosition", "paolo")]),
  },
  {
    name: "shared library",
    enters: ["admin-only write refused to a responsible", "admin-only write accepted to the admin", "interviewer creates shared data"],
    build: (): History => base([at("deletePreset", "anna"), at("updateReference", "admin"), at("createPreset", "luca"), at("createReference", "marco"), at("deleteExercise", "anna"), at("reorderReference", "admin"), at("updatePreset", "marco"), at("deleteReference", "paolo")]),
  },
  {
    name: "a disabled user and a library exercise",
    enters: ["banned user refused", "unverified admin refused", "library exercise edited by the responsible", "library exercise refused to a default interviewer"],
    build: (): History => base([at("editPosition", "ex"), at("createPreset", "ex"), at("deletePreset", "nv"), at("start", "nv"), at("editLibraryExercise", "anna"), at("editLibraryExercise", "marco")]),
  },
  {
    name: "admin everywhere",
    enters: ["admin organizes another's position", "admin conducts off the panel"],
    build: (): History => base([at("transfer", "admin", { to: 2 }), at("deletePosition", "admin"), at("start", "admin"), at("sessionQuestions", "admin")], { owner: 1 }),
  },
];

const STATES = constructed.flatMap((c) => c.enters);

const histories = { arbitrary: historyArbitrary, states: STATES, runs: 40, fixedSeeds: [20261212], constructed };

// ---------------------------------------------------------------- model

type Relations = { owner: User; panel: User[]; defaults: User[] };
type StepExpected = { op: Op; law: Law; permitted: boolean };
type Expected = { steps: StepExpected[]; states: string[] };

const sameSet = (a: User[], b: User[]) => a.length === b.length && a.every((u) => b.includes(u));

/** The decisions, as one verdict per operation */
function permitted(op: Op, who: User, r: Relations, users: User[]): boolean {
  if (DISABLED.includes(who)) return false;
  const admin = ACTOR[who] === "admin";
  const responsible = who === r.owner;
  const onPanel = r.panel.includes(who);
  const isDefault = r.defaults.includes(who);
  switch (OPS[op].law) {
    case "organizer":
      // A save that keeps the defaults is preparation, not a change of them
      if (op === "setDefaults" && sameSet(users, r.defaults)) return admin || responsible || isDefault;
      return admin || responsible;
    case "preparer":
      if (op === "sessionQuestions") return admin || responsible || onPanel;
      // The second phase has no default interviewers; a library exercise has no phase
      if (op === "createExercise" || op === "editLibraryExercise") return admin || responsible;
      return admin || responsible || isDefault;
    case "conductor":
      return admin || onPanel || (op === "noShow" && responsible);
    case "admin":
      return admin || op === "createPreset" || op === "createReference";
  }
}

function model(plan: Plan): Expected {
  const r: Relations = { owner: plan.owner, panel: [...plan.panel], defaults: [...plan.defaults] };
  const states = new Set<string>();
  const formerOwners = new Set<User>();
  const formerPanel = new Set<User>();
  const formerDefaults = new Set<User>();
  const steps = plan.actions.map(({ op, who, users, to }): StepExpected => {
    const law = OPS[op].law;
    const ok = permitted(op, who, r, users);
    const admin = ACTOR[who] === "admin";
    // reach: read off the relations, never off production
    if (law === "organizer" && !admin) {
      if (formerOwners.has(who) && !ok) states.add("old responsible refused after a transfer");
      if (ok && formerOwners.size > 0) states.add("new responsible organizes after a transfer");
      if (!ok && ACTOR[who] === "owner") states.add("other responsible refused");
      if (!ok && ACTOR[who] === "interviewer") states.add("interviewer refused to organize");
      if (op === "setDefaults" && !ok && r.defaults.includes(who)) states.add("default interviewer refused to change the defaults");
    }
    if (law === "organizer" && admin && who !== r.owner) states.add("admin organizes another's position");
    if (law === "conductor" && op !== "noShow") {
      if (who === r.owner && !r.panel.includes(who)) states.add("responsible off the panel refused to conduct");
      if (who === r.owner && r.panel.includes(who)) states.add("responsible on the panel conducts");
      if (ACTOR[who] === "interviewer" && ok) states.add("interviewer on the panel conducts");
      if (admin && !r.panel.includes(who)) states.add("admin conducts off the panel");
    }
    if (op === "noShow" && who === r.owner && !r.panel.includes(who)) states.add("responsible marks a no-show off the panel");
    if ((law === "conductor" || op === "sessionQuestions") && formerPanel.has(who) && !ok) states.add("interviewer removed from the panel refused");
    if (law === "preparer" && op !== "sessionQuestions" && ACTOR[who] === "interviewer") {
      if (op === "createExercise" && !ok) states.add("phase without defaults refused to an interviewer");
      if (op === "preparePhase" && ok) states.add("default interviewer prepares the phase");
      if (op !== "createExercise" && ok && formerDefaults.size > 0) states.add("new default interviewer prepares");
      if (op !== "createExercise" && !ok && formerDefaults.has(who)) states.add("old default interviewer refused");
    }
    if (law === "admin") {
      const open = op === "createPreset" || op === "createReference";
      if (!open && ACTOR[who] === "owner") states.add("admin-only write refused to a responsible");
      if (!open && admin) states.add("admin-only write accepted to the admin");
      if (open && ACTOR[who] === "interviewer") states.add("interviewer creates shared data");
    }
    if (who === BANNED) states.add("banned user refused");
    if (who === UNVERIFIED) states.add("unverified admin refused");
    if (op === "editLibraryExercise" && ok && who === r.owner) states.add("library exercise edited by the responsible");
    if (op === "editLibraryExercise" && !ok && r.defaults.includes(who)) states.add("library exercise refused to a default interviewer");
    // dynamics: an accepted relation change holds for the next steps
    if (ok && op === "transfer" && to !== r.owner) {
      formerOwners.add(r.owner);
      r.owner = to;
    }
    if (ok && op === "reschedule") {
      for (const u of r.panel) if (!users.includes(u)) formerPanel.add(u);
      r.panel = [...users];
    }
    if (ok && op === "setDefaults") {
      for (const u of r.defaults) if (!users.includes(u)) formerDefaults.add(u);
      r.defaults = [...users];
    }
    return { op, law, permitted: ok };
  });
  return { steps, states: [...states] };
}

// ---------------------------------------------------------------- driver

const WHEN = "2026-12-20T09:00:00.000Z";
const QUESTION = {
  type: "open_question" as const,
  question: "Spiega il concetto di closure in JavaScript",
  sampleAnswer: "Una funzione che ricorda lo scope in cui è nata.",
  keywords: ["closure"],
};

function seed(plan: Plan) {
  memoryPrisma.load({
    user: USERS.map((id) => ({ id, name: id, actor: ACTOR[id], role: ACTOR[id] === "admin" ? "admin" : "user", banned: id === BANNED, emailVerified: id !== UNVERIFIED })),
    candidate: [{ id: "c1", firstName: "Mario", lastName: "Rossi", email: "mario@example.com", doNotContact: false }],
    // Paolo's other position comes first: a lookup that loses its `where` finds it
    position: [
      { id: "other", title: "Frontend", ownerId: "paolo", engagementType: "internal", status: "open" },
      { id: "pos", title: "Backend", ownerId: plan.owner, engagementType: "internal", status: "open" },
    ],
    positionPhase: [
      { id: "p1", positionId: "pos", name: "Tecnico", type: "technical", order: 1 },
      { id: "p2", positionId: "pos", name: "Finale", type: "final", order: 2 },
    ],
    phasePreparation: [{ id: "prep", positionPhaseId: "p1", version: 1 }],
    phasePreparationItem: [{ id: "item", preparationId: "prep", kind: "checklist", text: "Verifica il setup", origin: "manual", order: 1 }],
    phasePreparationInterviewer: plan.defaults.map((userId) => ({ id: `d-${userId}`, preparationId: "prep", userId })),
    application: [{ id: "app", candidateId: "c1", positionId: "pos", stage: "in_phases", decision: null, practicalInfo: null, createdAt: new Date(0) }],
    applicationPhase: [{ id: "ap", applicationId: "app", positionPhaseId: "p1", status: "session_planned" }],
    phaseSession: [{ id: "s1", applicationPhaseId: "ap", status: "scheduled", scheduledAt: new Date(WHEN), durationMinutes: 60, meetingUrl: null, sequence: 0, startedAt: null, endedAt: null, createdAt: new Date(0) }],
    sessionInterviewer: plan.panel.map((userId) => ({ id: `si-${userId}`, sessionId: "s1", userId })),
    exercise: [
      { id: "e1", title: "Closure", positionId: "pos", positionPhaseId: "p1", timeLimit: null, createdBy: "anna", createdAt: new Date(0) },
      { id: "e2", title: "In libreria", positionId: "pos", positionPhaseId: null, timeLimit: null, createdBy: "anna", createdAt: new Date(0) },
    ],
    question: [{ id: "q1", type: "open_question", question: QUESTION.question, keywords: [], isFavorite: false, archiveUrl: null }],
    exerciseQuestion: [{ id: "eq1", exerciseId: "e1", questionId: "q1", order: 0 }],
    preset: [{ id: "pr1", name: "base", label: "Base", icon: "code", questionType: "open_question", tags: ["js"], difficulty: 2 }],
    referenceData: [
      { id: "rd1", category: "framework", label: "React", isActive: true, order: 0 },
      { id: "rd2", category: "framework", label: "Vue", isActive: true, order: 1 },
    ],
  });
}

/** Rows in a fixed order, Dates as instants: two equal databases serialize the same */
const serialize = () => {
  const db = memoryPrisma.snapshot();
  return JSON.stringify(Object.keys(db).sort().map((model) => [model, db[model]]));
};

const setRow = (model: string, id: string, data: Record<string, unknown>) =>
  Object.assign(memoryPrisma.tables[model]!.find((row) => row.id === id)!, data);

/** Puts the database in the state the operation needs, so only the user decides */
function arrange(op: Op) {
  if (op === "complete" || op === "openExercise") setRow("phaseSession", "s1", { status: "in_progress", startedAt: new Date(WHEN) });
  if (op === "schedule") setRow("phaseSession", "s1", { status: "cancelled" });
  if (op === "notifyOutcome") setRow("application", "app", { stage: "rejected" });
  if (op === "deletePosition") memoryPrisma.tables.application = [];
}

const actorOf = (who: User) => ({ userId: who, role: ACTOR[who] === "admin" ? ("admin" as const) : ("user" as const) });
const rowsOf = (model: string) => memoryPrisma.tables[model] ?? [];

function run({ op, who, users, to }: Action): Promise<unknown> {
  const actor = actorOf(who);
  const owner = () => rowsOf("position").find((row) => row.id === "pos")!.ownerId as string;
  const version = () => rowsOf("phasePreparation").find((row) => row.positionPhaseId === "p1")!.version as number;
  const defaults = () => rowsOf("phasePreparationInterviewer").map((row) => row.userId as string);
  const prep = (interviewerIds: string[]) =>
    savePhasePreparation(actor, { positionPhaseId: "p1", version: version(), items: [{ kind: "question", text: "Come gestisci gli errori?", origin: "manual" }], interviewerIds });
  switch (op) {
    case "editPosition":
      return updatePosition(actor, "pos", { title: "Backend senior", ownerId: owner() });
    case "transfer":
      return updatePosition(actor, "pos", { title: "Backend", ownerId: to });
    case "closePosition":
      return updatePositionStatus(actor, "pos", "closed");
    case "deletePosition":
      return deletePosition(actor, "pos");
    case "addPhase":
      return addPositionPhase(actor, "pos", { name: "Extra", type: "technical" });
    case "renamePhase":
      return updatePositionPhase(actor, "p2", { name: "Colloquio finale", type: "final" });
    case "removePhase":
      return removePositionPhase(actor, "p2");
    case "reorderPhases":
      return reorderPositionPhases(actor, "pos", ["p1", "p2"]);
    case "setDefaults":
      return prep(users);
    case "practicalInfo":
      return updateApplicationPracticalInfo(actor, { applicationId: "app", practicalInfo: { noticePeriod: "1 mese" } });
    case "notifyOutcome":
      return setCandidateNotified(actor, { applicationId: "app", notified: true });
    case "schedule":
      return scheduleSession(actor, { applicationPhaseId: "ap", scheduledAt: WHEN, durationMinutes: 60, interviewerIds: ["marco"] });
    case "reschedule":
      return rescheduleSession(actor, { sessionId: "s1", scheduledAt: WHEN, durationMinutes: 45, interviewerIds: users });
    case "cancel":
      return cancelSession(actor, { sessionId: "s1" });
    case "preparePhase":
      return prep(defaults());
    case "editExercise":
      return saveExercise(actor, { exerciseId: "e1", title: "Closure 2", timeLimit: null, questions: [QUESTION] });
    case "editLibraryExercise":
      return saveExercise(actor, { exerciseId: "e2", title: "In libreria 2", timeLimit: null, questions: [QUESTION] });
    case "createExercise":
      return saveExercise(actor, { positionPhaseId: "p2", title: "Finale", timeLimit: null, questions: [QUESTION] });
    case "detachExercise":
      return detachExerciseFromPhase(actor, "e1");
    case "removeQuestion":
      return removeQuestionFromExercise(actor, "e1", "q1");
    case "sessionQuestions":
      return saveSessionQuestions(actor, { sessionId: "s1", questions: [{ text: "Raccontami il progetto più recente", origin: "manual" }] });
    case "start":
      return startSession(actor, { sessionId: "s1" });
    case "complete":
      return completeSession(actor, { sessionId: "s1" });
    case "openExercise":
      return openSessionExercise(actor, { sessionId: "s1" });
    case "noShow":
      return markSessionNoShow(actor, { sessionId: "s1" });
    case "deleteExercise":
      return deleteExercise(actor, "e1");
    case "updatePreset":
      return updatePreset(actor, "pr1", { label: "Base 2" });
    case "deletePreset":
      return deletePreset(actor, "pr1");
    case "updateReference":
      return updateReferenceData(actor, "rd1", { label: "React.js" });
    case "deleteReference":
      return deleteReferenceData(actor, "rd1");
    case "reorderReference":
      return reorderReferenceData(actor, ["rd2", "rd1"]);
    case "createPreset":
      // The action parses the form with this schema before the service runs; each creation takes a free name
      return createPreset(actor, createPresetSchema.parse({ name: `nuovo-${memoryPrisma.snapshot().preset?.length ?? 0}`, label: "Nuovo", icon: "code", questionType: "open_question", tags: ["js"], difficulty: 3 }));
    case "createReference":
      return createReferenceData(actor, { category: "framework", label: "Svelte", isActive: true, order: 2 }, false);
  }
}

type StepObserved = { op: Op; accepted: boolean; crash: boolean; error?: string; unchanged: boolean };

/** A fixed clock before WHEN: a session date is never in the past */
const NOW = Date.parse("2026-12-01T09:00:00.000Z");

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  try {
    await steps(plan, observe);
  } finally {
    vi.useRealTimers();
  }
}

async function steps(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  seed(plan);
  for (const [i, action] of plan.actions.entries()) {
    const saved = memoryPrisma.snapshot();
    arrange(action.op);
    const before = serialize();
    let outcome: { accepted: boolean; crash: boolean; error?: string };
    try {
      await run(action);
      outcome = { accepted: true, crash: false };
    } catch (error) {
      outcome = { accepted: false, crash: !(error instanceof UserError), error: String((error as Error).message ?? error) };
    }
    observe(`step ${i}`, { op: action.op, ...outcome, unchanged: serialize() === before } satisfies StepObserved);
    const keeps = "keeps" in OPS[action.op] && outcome.accepted;
    if (!keeps) memoryPrisma.load(saved);
  }
}

// ---------------------------------------------------------------- checks

const stepsOf = (trace: ReadonlyArray<Observation>) =>
  trace.filter((o) => o.checkpoint.startsWith("step ")).map((o) => ({ checkpoint: o.checkpoint, index: Number(o.checkpoint.slice(5)), seen: o.value as StepObserved }));

/** The verdict of every step of the law's operations is the decisions' verdict */
const verdictCheck =
  (law: Law, name: string) =>
  (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const { checkpoint, index, seen } of stepsOf(trace)) {
      const want = expected.steps[index]!;
      if (want.law !== law) continue;
      if (seen.crash) return violation(checkpoint, `${want.op} crashed: ${seen.error}`, name);
      const verdict = differs(`${checkpoint} ${want.op} accepted`, name, seen.accepted, want.permitted);
      if (verdict) return verdict;
    }
    return pass;
  };

const LAW_REFUSAL = "refusal writes nothing";
function checkRefusal(_plan: Plan, trace: ReadonlyArray<Observation>): Verdict {
  for (const { checkpoint, seen } of stepsOf(trace)) {
    if (seen.accepted) continue;
    if (seen.crash) return violation(checkpoint, `${seen.op} refused with a crash: ${seen.error}`, LAW_REFUSAL);
    if (!seen.unchanged) return violation(checkpoint, `${seen.op} refused but wrote: ${seen.error}`, LAW_REFUSAL);
  }
  return pass;
}

// ---------------------------------------------------------------- calibrations

const editStep = (trace: ReadonlyArray<Observation>, index: number, edit: (seen: StepObserved) => StepObserved) =>
  trace.map((o) => (o.checkpoint === `step ${index}` ? { ...o, value: edit(o.value as StepObserved) } : o));
const flip = (seen: StepObserved): StepObserved => ({ ...seen, accepted: !seen.accepted, crash: false });

const common = {
  histories,
  resolve,
  model: (plan: Plan) => model(plan),
  reached: (_plan: Plan, _trace: ReadonlyArray<Observation>, expected: Expected) => expected.states,
  driver,
};

const LAW_ORGANIZER = "organizer";
const LAW_PREPARER = "preparer";
const LAW_CONDUCTOR = "conductor";
const LAW_ADMIN = "admin only";

describe("who may write selection data", () => {
  oracleProperty({
    ...common,
    id: "access/organizer",
    owns: [
      "lib/services/access.ts#assertOrganizer",
      "lib/services/positions.ts#updatePosition",
      "lib/services/positions.ts#updatePositionStatus",
      "lib/services/positions.ts#deletePosition",
      "lib/services/position-phases.ts#addPositionPhase",
      "lib/services/position-phases.ts#updatePositionPhase",
      "lib/services/position-phases.ts#removePositionPhase",
      "lib/services/position-phases.ts#reorderPositionPhases",
      "lib/services/phase-preparations.ts#savePhasePreparation",
      "lib/services/applications.ts#updateApplicationPracticalInfo",
      "lib/services/candidate-notice.ts#setCandidateNotified",
      "lib/services/sessions.ts#scheduleSession",
      "lib/services/sessions.ts#rescheduleSession",
      "lib/services/sessions.ts#cancelSession",
    ],
    law: {
      statement:
        "For every edit, status change, deletion or transfer of the position, change to its path, change of a phase's default interviewers, edit of the official practical info, marking the candidate of a closed application as told the outcome, and scheduling, rescheduling or cancelling of a session, the service accepts if and only if the user is the position's current responsible or an admin. A banned user, or one whose email is not verified, is refused.",
      authority: AUTHORITY,
      limits: "One position; the verdict is judged on a state where the flow allows the operation, so flow refusals are not mixed in.",
    },
    check: verdictCheck("organizer", LAW_ORGANIZER),
    calibrations: [
      {
        name: "the old responsible still organizes",
        law: LAW_ORGANIZER,
        history: { constructed: "transfer, then the old responsible organizes" },
        corrupt: (trace) => editStep(trace, 1, flip),
      },
    ],
  });

  oracleProperty({
    ...common,
    id: "access/preparer",
    owns: [
      "lib/services/access.ts#assertPhasePreparer",
      "lib/services/access.ts#assertExerciseEditor",
      "lib/services/access.ts#assertSessionMember",
      "lib/services/phase-preparations.ts#savePhasePreparation",
      "lib/services/exercises.ts#saveExercise",
      "lib/services/exercises.ts#detachExerciseFromPhase",
      "lib/services/questions.ts#removeQuestionFromExercise",
      "lib/services/sessions.ts#saveSessionQuestions",
    ],
    law: {
      statement:
        "For every save of a phase preparation that keeps its default interviewers, and every create, edit or detach of a phase's exercise or of its questions, the service accepts if and only if the user is the position's responsible, a default interviewer of that phase or an admin; for an exercise in the library, if and only if the user is the responsible or an admin; for the personal questions of a session, if and only if the user is the responsible, on the session's panel or an admin. A banned user, or one whose email is not verified, is refused.",
      authority: AUTHORITY,
      limits: "One exercise on a phase and one in the library, of the same position.",
    },
    check: verdictCheck("preparer", LAW_PREPARER),
    calibrations: [
      {
        name: "a phase without defaults accepts an interviewer",
        law: LAW_PREPARER,
        history: { constructed: "default interviewer prepares, cannot pick the defaults" },
        corrupt: (trace) => editStep(trace, 3, flip),
      },
    ],
  });

  oracleProperty({
    ...common,
    id: "access/conductor",
    owns: [
      "lib/services/access.ts#assertConductor",
      "lib/services/sessions.ts#startSession",
      "lib/services/sessions.ts#completeSession",
      "lib/services/sessions.ts#markSessionNoShow",
      "lib/services/session-exercises.ts#openSessionExercise",
    ],
    law: {
      statement:
        "Starting, completing and opening the exercise of a session are accepted if and only if the user is on the session's panel or an admin (the responsible only when on the panel); marking it a no-show, if and only if the user is on the panel, the responsible or an admin. A banned user, or one whose email is not verified, is refused.",
      authority: AUTHORITY,
      limits: "One session; its own feedback is guarded by submitFeedback and judged elsewhere.",
    },
    check: verdictCheck("conductor", LAW_CONDUCTOR),
    calibrations: [
      {
        name: "the responsible conducts off the panel",
        law: LAW_CONDUCTOR,
        history: { constructed: "responsible on and off the panel" },
        corrupt: (trace) => editStep(trace, 0, flip),
      },
    ],
  });

  oracleProperty({
    ...common,
    id: "access/admin-only",
    owns: [
      "lib/services/access.ts#assertAdmin",
      "lib/services/exercises.ts#deleteExercise",
      "lib/services/presets.ts#createPreset",
      "lib/services/presets.ts#updatePreset",
      "lib/services/presets.ts#deletePreset",
      "lib/services/reference-data.ts#createReferenceData",
      "lib/services/reference-data.ts#updateReferenceData",
      "lib/services/reference-data.ts#deleteReferenceData",
      "lib/services/reference-data.ts#reorderReferenceData",
    ],
    law: {
      statement:
        "Deleting an exercise, editing or deleting a preset, and editing, deleting or reordering reference data are accepted if and only if the user is an admin; creating a preset or a reference datum is accepted for every user who is neither banned nor unverified.",
      authority: AUTHORITY,
      limits: "The duplicate check of new reference data is not part of this law.",
    },
    check: verdictCheck("admin", LAW_ADMIN),
    calibrations: [
      {
        name: "a responsible deletes a preset",
        law: LAW_ADMIN,
        history: { constructed: "shared library" },
        corrupt: (trace) => editStep(trace, 0, flip),
      },
    ],
  });

  oracleProperty({
    ...common,
    id: "access/refusal",
    owns: ["lib/services/access.ts"],
    law: {
      statement: "Every refused write is a UserError, never a crash, and leaves every row of the database as it was before the call.",
      authority: AUTHORITY,
      limits: "Rows of the models the in-memory database knows.",
    },
    check: checkRefusal,
    calibrations: [
      {
        name: "a refusal that wrote",
        law: LAW_REFUSAL,
        history: { constructed: "another responsible and the interviewers organize" },
        corrupt: (trace) => editStep(trace, 0, (seen) => ({ ...seen, accepted: false, crash: false, unchanged: false })),
      },
    ],
  });
});

describe("reads of access", () => {
  oracleProperty({
    owns: [
      "lib/services/access.ts",
      "lib/services/applications.ts#updateApplicationPracticalInfo",
      "lib/services/candidate-notice.ts#setCandidateNotified",
      "lib/services/exercises.ts#deleteExercise",
      "lib/services/exercises.ts#detachExerciseFromPhase",
      "lib/services/exercises.ts#saveExercise",
      "lib/services/phase-preparations.ts#savePhasePreparation",
      "lib/services/position-phases.ts#addPositionPhase",
      "lib/services/position-phases.ts#removePositionPhase",
      "lib/services/position-phases.ts#reorderPositionPhases",
      "lib/services/position-phases.ts#updatePositionPhase",
      "lib/services/positions.ts#deletePosition",
      "lib/services/positions.ts#updatePosition",
      "lib/services/positions.ts#updatePositionStatus",
      "lib/services/presets.ts#createPreset",
      "lib/services/presets.ts#deletePreset",
      "lib/services/presets.ts#updatePreset",
      "lib/services/questions.ts#removeQuestionFromExercise",
      "lib/services/reference-data.ts#createReferenceData",
      "lib/services/reference-data.ts#deleteReferenceData",
      "lib/services/reference-data.ts#reorderReferenceData",
      "lib/services/reference-data.ts#updateReferenceData",
      "lib/services/session-exercises.ts#openSessionExercise",
      "lib/services/sessions.ts#cancelSession",
      "lib/services/sessions.ts#completeSession",
      "lib/services/sessions.ts#markSessionNoShow",
      "lib/services/sessions.ts#rescheduleSession",
      "lib/services/sessions.ts#saveSessionQuestions",
      "lib/services/sessions.ts#scheduleSession",
      "lib/services/sessions.ts#startSession",
    ],
    ...projectedReads({ id: "access/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
