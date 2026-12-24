/**
 * This oracle owns the decisions on a phase and the growth of a path: who
 * gives avanti (`advanceApplicationPhase`) or stop (`stopApplication`), what
 * each records, and where a phase added to the path (`addPositionPhase`)
 * goes and when it is refused, checked on the database after every step. It
 * owns those three functions of lib/services/application-phases.ts and
 * lib/services/position-phases.ts.
 *
 * ```ts
 * advanceApplicationPhase(olga, { applicationPhaseId: a1 @ HR }) // → HR advanced by olga, now; a1 enters Tecnico
 * advanceApplicationPhase(ada, { applicationPhaseId: a1 @ HR })  // → refused: only the responsible decides
 * stopApplication(olga, { applicationId: "a4", reasonId: "r1" }) // → HR stopped with r1, no note; a4 rejected, now
 * addPositionPhase(olga, "pos", { name: "Extra", type: "final" }) // → the path ends HR, Tecnico, Finale, Extra
 * addPositionPhase(olga, "pw", { name: "Extra", type: "final" })  // → refused when a6 waits for its final decision
 * reorderPositionPhases(olga, "pos", ["pA", "pC", "pB"])  // → refused: pC was reached after pA and pB
 * ```
 *
 * When does an application wait for its final decision? When the last
 * phase of its path is advanced and it is neither decided nor closed, the
 * same condition under which the final decision is accepted. a6 was put
 * back to triage by an admin after its only phase was advanced: its final
 * decision is still accepted, so a new last phase on its position would
 * refuse a decision that was due. a5 (rejected) and a8 (hired) have every
 * phase advanced too, and they never block.
 *
 * The phase a stop records on is the current one: the last phase of the
 * path the application has reached and not advanced. pos's path is stored
 * as Finale (order 30), HR (10), Tecnico (20), and pw's only phase has order
 * 15: avanti enters the next phase of the application's own path by order,
 * not the next row stored nor the next order of any path.
 *
 * The laws, from knowledge/domain_model.md ("Triage, advance/stop and final
 * decision: position's responsible only"; "only active reasons are accepted
 * for new triage, stop or rejection"), the comment of addPositionPhase ("Adds
 * a phase after the last one … Refused while an application of the position
 * waits for its final decision") and the decisions of Paolo Bernardini
 * (GitHub violabg), 2026-12-09 and 2026-12-13. Only the responsible: for
 * every avanti or stop, an admin, another responsible or an interviewer is
 * refused with "Solo il responsabile della posizione può decidere", and
 * nothing changes. Avanti and stop records: an accepted avanti or stop
 * records on the phase its outcome, the reason and note as entered (none
 * when not given; avanti takes neither), who decided and when; stop also
 * sets the application's stage to rejected and stamps its change time; an
 * unknown or inactive reason is refused. A new phase: it goes after the last
 * phase of the path, with the name (as the form trims it) and type entered,
 * and it is refused while an application of the position waits for its
 * final decision.
 *
 * How the oracle knows. The model keeps each path as a list and each
 * application's stage and phase rows as plain records, and replays the
 * commands with the flow's other rules (avanti only on a phase awaiting the
 * decision and enters the next phase; stop never on a closed application,
 * in triage, or after the last phase) from the comments of
 * lib/services/application-phases.ts that the turn oracle enforces. The
 * driver runs the real services on the in-memory database
 * (tests/mocks/memory-prisma.ts) with the clock set to a distinct minute per
 * step, and reads every path and every application back after each step.
 * A path is read in order, with a flag that every order is a number and
 * none repeats.
 *
 * Stop ends the interview: for every accepted stop, the active session of
 * the stopped phase is cancelled, and so is its exercise attempt while
 * pending or in progress; an attempt the candidate finished keeps its
 * status. Command results: avanti returns the application, candidate,
 * position, the phase decided, the phase entered (none after the last) and
 * the stage; stop returns the application, candidate, position and the
 * phase stopped (none when no phase was reached); a new phase returns the
 * phase created. The callers refresh pages and redirect from these ids.
 *
 * Path edits: an edited phase stores the name (as the form trims it) and
 * type entered; a removed phase leaves the path with its preparation and
 * exercise, refused once an application reached it; a reorder gives the path
 * exactly the order sent, refused when the list is not exactly the
 * position's phases, or when it changes which phases come before a phase an
 * application reached (the current and next phase derive from the order).
 * An unknown phase is refused. pu has no applications, so its phases move
 * and go freely; a14 and a15 are phase states only an admin's direct edit
 * of a phase produces, where the current phase is not the last row reached.
 *
 * Limits: a path is changed only by its position's responsible (who may is
 * the access oracle's law); each application holds at most one session; the
 * edit and removal return the position id. Reorder results are not compared.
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

import { advanceApplicationPhase, stopApplication } from "@/lib/services/application-phases";
import { addPositionPhase, removePositionPhase, reorderPositionPhases, updatePositionPhase } from "@/lib/services/position-phases";
import { UserError } from "@/lib/services/user-error";

const PATH_AUTHORITY =
  'The comments of removePositionPhase ("A phase an application has reached is refused") and reorderPositionPhases ("The relative order of a phase an application has reached never changes: the current and next phase of an application derive from the order. Phases nobody has reached can still move among themselves"). Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: these, with the edit of a phase\'s name and type, adopted as laws.';

const AUTHORITY =
  'knowledge/domain_model.md: "Triage, advance/stop and final decision: position\'s responsible only"; "only active reasons are accepted for new triage, stop or rejection". The comment of addPositionPhase: "Adds a phase after the last one … Refused while an application of the position waits for its final decision". The comment of stopApplication: "cancels the active session and its open exercise attempt". Decisions by Paolo Bernardini (GitHub violabg), 2026-12-09 (a phase cannot be added while an application waits for its final decision) and 2026-12-13 (avanti/stop and the new phase adopted as laws; an application put back to triage with every phase advanced is still decided; stop cancels the open exercise attempt as cancel and no-show do; every command returns the ids its callers refresh from).';

const NOT_OWNER = "Solo il responsabile della posizione può decidere";
const CLOSED = "La candidatura è già chiusa";
const NOT_READY = "La fase non ha ancora tutti i riscontri";
const PHASE_NOT_FOUND = "Fase non trovata";
const IN_TRIAGE = "In triage usa Scarta";
const BAD_REASON = "Motivo non valido";
const AFTER_LAST = "Dopo l'ultima fase la candidatura si scarta con la decisione finale";
const WAITING = "Una candidatura aspetta la decisione finale: registrala prima di aggiungere una fase";
const REACHED = "La fase è già stata raggiunta da una candidatura e non si può togliere";
const BAD_ORDER = "Ordine delle fasi non valido";
const MOVED = "Le fasi già raggiunte da una candidatura non si possono spostare";

// ---------------------------------------------------------------- histories

/** olga is responsible of pos and pw, piero of pe, ada an admin, ivo an interviewer */
const ACTORS = ["olga", "piero", "ada", "ivo"] as const;
const POSITIONS = ["pos", "pw", "pe", "pu"] as const;
type PositionId = (typeof POSITIONS)[number];
const OWNERS: Record<PositionId, string> = { pos: "olga", pw: "olga", pe: "piero", pu: "olga" };
/** Each path in the order its rows were stored */
const PATHS: Record<PositionId, Array<{ id: string; name: string; type: string; order: number }>> = {
  pos: [
    { id: "pC", name: "Finale", type: "final", order: 30 },
    { id: "pA", name: "HR", type: "screening", order: 10 },
    { id: "pB", name: "Tecnico", type: "technical", order: 20 },
  ],
  // An order between pos's first two phases: the next phase is looked up in the application's own path
  pw: [{ id: "wA", name: "Colloquio", type: "technical", order: 15 }],
  pe: [],
  // No application reached it; its first phase has a preparation and an exercise
  pu: [
    { id: "u1", name: "Conoscitivo", type: "screening", order: 1 },
    { id: "u2", name: "Tecnico", type: "technical", order: 2 },
  ],
};
/** The path phases holding a preparation and an exercise */
const PREPARED = ["u1"];
const ALL = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, "advanced"]));
type SessionSeed = { phase: string; status: "scheduled" | "in_progress"; attempt: "pending" | "in_progress" | "completed" | null };
const APPS: Record<string, { positionId: PositionId; stage: string; decision: string | null; phases: Record<string, string>; session?: SessionSeed }> = {
  a1: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "awaiting_decision" } },
  a2: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "advanced", pB: "awaiting_decision" } },
  a3: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "advanced", pB: "advanced", pC: "awaiting_decision" } },
  a4: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "pending" } },
  // Closed by an admin by its stage alone
  a5: { positionId: "pos", stage: "rejected", decision: null, phases: ALL("pA", "pB", "pC") },
  // Put back to triage by an admin after its only phase was advanced
  a6: { positionId: "pw", stage: "triage", decision: null, phases: ALL("wA") },
  a8: { positionId: "pos", stage: "hired", decision: "hired", phases: ALL("pA", "pB", "pC") },
  // Moved to in_phases by an admin before it entered a phase: a stop closes it with no phase to record on
  a9: { positionId: "pe", stage: "in_phases", decision: null, phases: {} },
  // An interview of the current phase under way, its exercise in every state, or still to come
  a10: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "session_planned" }, session: { phase: "pA", status: "in_progress", attempt: "pending" } },
  a11: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "session_planned" }, session: { phase: "pA", status: "in_progress", attempt: "in_progress" } },
  a12: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "advanced", pB: "session_planned" }, session: { phase: "pB", status: "scheduled", attempt: null } },
  a13: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "session_planned" }, session: { phase: "pA", status: "in_progress", attempt: "completed" } },
  // Phase states only an admin's direct edit of a phase produces
  a14: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "pending", pB: "session_planned" } },
  a15: { positionId: "pos", stage: "in_phases", decision: null, phases: { pA: "pending", pB: "advanced" } },
};
const APP_IDS = Object.keys(APPS);
const REASONS = ["r1", "r2", "missing"] as const;
const ACTIVE_REASONS = new Set(["r1"]);
const NOTES = [undefined, "Ritirato dal candidato"] as const;
/** Names as the form sends them: the form's schema trims them */
const NAMES = ["Extra", "  Colloquio CTO  "] as const;
const TYPES = ["screening", "technical", "final"] as const;
const KINDS = ["advance", "stop", "add", "edit", "remove", "reorder"] as const;
/** How a reorder rearranges the path as stored: the last three send a list that is not the path's phases */
const PERMS = ["identity", "swapLast", "swapFirst", "reverse", "rotate", "dropLast", "repeatFirst", "unknownLast"] as const;
type Perm = (typeof PERMS)[number];
const permute = (ids: string[], perm: Perm): string[] => {
  const list = [...ids];
  const swap = (a: number, b: number) => (list.length > 1 ? ([list[a], list[b]] = [list[b]!, list[a]!]) : undefined);
  if (perm === "swapLast") swap(list.length - 2, list.length - 1);
  else if (perm === "swapFirst") swap(0, 1);
  else if (perm === "reverse") list.reverse();
  else if (perm === "rotate") list.push(...list.splice(0, 1));
  else if (perm === "dropLast") list.pop();
  else if (perm === "repeatFirst" && list.length > 1) list[list.length - 1] = list[0]!;
  else if (perm === "unknownLast") list[Math.max(list.length - 1, 0)] = "unknown";
  return list;
};

type Step = { kind: number; actor: number; app: number; rank: number; reason: number; note: number; position: number; name: number; type: number; perm: number };
type History = { steps: Step[] };
type Command =
  | { kind: "advance"; actor: string; app: string; rank: number }
  | { kind: "stop"; actor: string; app: string; reason: string; note: string | undefined }
  | { kind: "add"; position: PositionId; name: string; type: (typeof TYPES)[number] }
  | { kind: "edit"; position: PositionId; rank: number; name: string; type: (typeof TYPES)[number] }
  | { kind: "remove"; position: PositionId; rank: number }
  | { kind: "reorder"; position: PositionId; perm: Perm };
type Plan = { history: History; commands: Command[] };

const resolve = (history: History): Plan => ({
  history,
  commands: history.steps.map((s): Command => {
    const kind = KINDS[s.kind]!;
    if (kind === "advance") return { kind, actor: ACTORS[s.actor]!, app: APP_IDS[s.app]!, rank: s.rank };
    if (kind === "stop") return { kind, actor: ACTORS[s.actor]!, app: APP_IDS[s.app]!, reason: REASONS[s.reason]!, note: NOTES[s.note] };
    const position = POSITIONS[s.position]!;
    if (kind === "add") return { kind, position, name: NAMES[s.name]!, type: TYPES[s.type]! };
    if (kind === "edit") return { kind, position, rank: s.rank, name: NAMES[s.name]!, type: TYPES[s.type]! };
    if (kind === "remove") return { kind, position, rank: s.rank };
    return { kind, position, perm: PERMS[s.perm]! };
  }),
});

const BLANK: Step = { kind: 0, actor: 0, app: 0, rank: 0, reason: 0, note: 0, position: 0, name: 0, type: 0, perm: 0 };
const app = (id: string) => APP_IDS.indexOf(id);
const actor = (id: string) => ACTORS.indexOf(id as (typeof ACTORS)[number]);
/** Avanti on the phase of the given rank in the path's order */
const advance = (id: string, rank: number, by = "olga"): Step => ({ ...BLANK, kind: 0, app: app(id), rank, actor: actor(by) });
const stop = (id: string, options: { by?: string; reason?: number; note?: number } = {}): Step => ({
  ...BLANK,
  kind: 1,
  app: app(id),
  actor: actor(options.by ?? "olga"),
  reason: options.reason ?? 0,
  note: options.note ?? 1,
});
const add = (position: PositionId, name = 0, type = 2): Step => ({ ...BLANK, kind: 2, position: POSITIONS.indexOf(position), name, type });
const edit = (position: PositionId, rank: number, name = 1, type = 0): Step => ({ ...BLANK, kind: 3, position: POSITIONS.indexOf(position), rank, name, type });
const remove = (position: PositionId, rank: number): Step => ({ ...BLANK, kind: 4, position: POSITIONS.indexOf(position), rank });
const reorder = (position: PositionId, perm: Perm): Step => ({ ...BLANK, kind: 5, position: POSITIONS.indexOf(position), perm: PERMS.indexOf(perm) });

const constructed = [
  {
    name: "avanti and stop by the responsible",
    enters: ["avanti entered the next phase", "avanti on the last phase", "stop with a note", "stop without a note", "stop on a pending phase", "stop with no phase reached"],
    build: (): History => ({ steps: [advance("a1", 0), advance("a2", 1), stop("a4", { note: 0 }), stop("a1"), advance("a3", 2), stop("a9", { by: "piero" })] }),
  },
  {
    name: "avanti and stop refused",
    enters: [
      "refused: admin",
      "refused: not the responsible",
      "refused: closed",
      "refused: not ready",
      "refused: in triage",
      "refused: inactive reason",
      "refused: unknown reason",
      "refused: phase not reached",
      "refused: after the last phase",
    ],
    build: (): History => ({
      steps: [
        advance("a1", 0, "ada"), stop("a2", { by: "piero" }), advance("a2", 1, "ivo"), advance("a5", 0), stop("a8"), advance("a4", 0),
        stop("a6"), stop("a1", { reason: 1 }), stop("a1", { reason: 2 }), advance("a1", 2), advance("a3", 2), stop("a3"),
      ],
    }),
  },
  {
    name: "phases added",
    enters: ["added after the last phase", "added to an empty path", "avanti entered an added phase", "name trimmed", "refused: waiting in triage"],
    build: (): History => ({ steps: [add("pos"), add("pe", 1, 0), add("pe", 0, 1), advance("a3", 2), add("pw")] }),
  },
  {
    name: "stop ends the interview",
    enters: ["stop cancels a pending attempt", "stop cancels an attempt in progress", "stop cancels a scheduled interview", "stop keeps a finished attempt"],
    build: (): History => ({ steps: [stop("a10"), stop("a11"), stop("a12"), stop("a13")] }),
  },
  {
    name: "stop on phases an admin edited",
    enters: ["stop on the last reached phase not advanced", "stop below an advanced phase"],
    build: (): History => ({ steps: [stop("a14"), stop("a15")] }),
  },
  {
    name: "path edited",
    enters: [
      "edited",
      "reached phase edited",
      "edit of an unknown phase refused",
      "removed with its preparation and exercise",
      "removed",
      "removal of a reached phase refused",
      "removal of an unknown phase refused",
    ],
    build: (): History => ({ steps: [edit("pu", 0), edit("pos", 1, 0, 2), edit("pe", 0), remove("pu", 0), remove("pos", 0), remove("pu", 3), remove("pu", 0)] }),
  },
  {
    name: "path reordered",
    enters: [
      "reordered",
      "order rewritten as it was",
      "reached phase moved refused",
      "unreached phases moved past reached ones",
      "invalid order: a phase missing",
      "invalid order: a phase repeated",
      "invalid order: an unknown phase",
    ],
    build: (): History => ({
      steps: [
        reorder("pu", "swapLast"), reorder("pos", "identity"), reorder("pos", "swapLast"), add("pos"), add("pos", 1), reorder("pos", "swapLast"),
        reorder("pu", "dropLast"), reorder("pu", "repeatFirst"), reorder("pu", "unknownLast"), reorder("pu", "swapLast"),
      ],
    }),
  },
  {
    name: "phase refused while the last phase is advanced",
    enters: ["refused: waiting in phases"],
    build: (): History => ({ steps: [advance("a3", 2), add("pos"), stop("a3")] }),
  },
];

const histories = {
  arbitrary: fc.record({
    steps: fc.array(
      fc.record({
        kind: fc.nat(KINDS.length - 1),
        actor: fc.nat(ACTORS.length - 1),
        app: fc.nat(APP_IDS.length - 1),
        rank: fc.nat(3),
        reason: fc.nat(REASONS.length - 1),
        note: fc.nat(NOTES.length - 1),
        position: fc.nat(POSITIONS.length - 1),
        name: fc.nat(NAMES.length - 1),
        type: fc.nat(TYPES.length - 1),
        perm: fc.nat(PERMS.length - 1),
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

type PhaseRecord = { status: string; outcome: string | null; reasonId: string | null; note: string | null; decidedBy: string | null; decidedAt: number | null };
type SessionRecord = { status: string; attempt: string | null };
type AppRecord = { stage: string; stageChangedAt: number | null; phases: Record<string, PhaseRecord>; sessions: Record<string, SessionRecord> };
type PathRow = { label: string; name: string; type: string };
type World = { apps: Record<string, AppRecord>; paths: Record<string, { rows: PathRow[]; ordered: boolean }>; prepared: string[] };
type Outcome = { accepted: boolean; errors?: string[]; result?: Record<string, unknown> };
type Expected = { steps: Array<{ outcome: Outcome; world: World }>; states: string[] };

const CLOSED_STAGES = ["hired", "engaged", "rejected"];
const entered = (status: string): PhaseRecord => ({ status, outcome: null, reasonId: null, note: null, decidedBy: null, decidedAt: null });

function model(plan: Plan): Expected {
  /** Each path as labels in the path's order; a new phase is appended, since it goes after the last */
  const paths: Record<string, PathRow[]> = Object.fromEntries(
    POSITIONS.map((p) => [p, [...PATHS[p]].sort((a, b) => a.order - b.order).map((r) => ({ label: r.id, name: r.name, type: r.type }))]),
  );
  const apps: Record<string, AppRecord> = Object.fromEntries(
    APP_IDS.map((id) => {
      const session = APPS[id]!.session;
      return [
        id,
        {
          stage: APPS[id]!.stage,
          stageChangedAt: null,
          phases: Object.fromEntries(Object.entries(APPS[id]!.phases).map(([k, s]) => [k, entered(s)])),
          sessions: session ? { [`s-${id}`]: { status: session.status, attempt: session.attempt } } : {},
        },
      ];
    }),
  );
  const decided = new Set(APP_IDS.filter((id) => APPS[id]!.decision !== null));
  const states = new Set<string>();
  const steps: Expected["steps"] = [];
  let added = 0;
  let prepared = [...PREPARED];
  const snapshot = (): World =>
    structuredClone({
      apps,
      paths: Object.fromEntries(Object.entries(paths).map(([p, rows]) => [p, { rows, ordered: true }])),
      prepared: prepared.flatMap((label) => [`${label} exercise`, `${label} preparation`]).sort(),
    });
  /** A path phase is reached once any application has entered it */
  const isReached = (label: string) => APP_IDS.some((id) => apps[id]!.phases[label]);

  /** The final decision is due: the last phase of the path advanced, no decision, not closed (the rule of the final-decision oracle) */
  const waits = (id: string) => {
    const a = apps[id]!;
    const last = paths[APPS[id]!.positionId]!.at(-1);
    return !decided.has(id) && !CLOSED_STAGES.includes(a.stage) && !!last && a.phases[last.label]?.status === "advanced";
  };

  for (const [i, c] of plan.commands.entries()) {
    const errors: string[] = [];
    let result: Record<string, unknown> | undefined;
    const refuse = (message: string, state: string) => void [errors.push(message), states.add(state)];
    if (c.kind === "edit" || c.kind === "remove") {
      const path = paths[c.position]!;
      const target = path[c.rank];
      if (!target) refuse(PHASE_NOT_FOUND, c.kind === "edit" ? "edit of an unknown phase refused" : "removal of an unknown phase refused");
      else if (c.kind === "edit") {
        states.add(isReached(target.label) ? "reached phase edited" : "edited");
        Object.assign(target, { name: c.name.trim(), type: c.type });
        result = { positionId: c.position };
      } else if (isReached(target.label)) refuse(REACHED, "removal of a reached phase refused");
      else {
        states.add(prepared.includes(target.label) ? "removed with its preparation and exercise" : "removed");
        path.splice(c.rank, 1);
        prepared = prepared.filter((label) => label !== target.label);
        result = { positionId: c.position };
      }
    } else if (c.kind === "reorder") {
      const current = paths[c.position]!.map((row) => row.label);
      const sent = permute(current, c.perm);
      if (sent.length !== current.length) refuse(BAD_ORDER, "invalid order: a phase missing");
      else if (new Set(sent).size !== sent.length) refuse(BAD_ORDER, "invalid order: a phase repeated");
      else if (sent.some((label) => !current.includes(label))) refuse(BAD_ORDER, "invalid order: an unknown phase");
      else {
        const before = (list: string[], label: string) => new Set(list.slice(0, list.indexOf(label)));
        const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
        if (current.some((label) => isReached(label) && !same(before(current, label), before(sent, label)))) refuse(MOVED, "reached phase moved refused");
        else {
          const moved = sent.some((label, k) => label !== current[k]);
          states.add(!moved ? "order rewritten as it was" : current.some(isReached) ? "unreached phases moved past reached ones" : "reordered");
          paths[c.position] = sent.map((label) => paths[c.position]!.find((row) => row.label === label)!);
        }
      }
    } else if (c.kind === "add") {
      const blocking = APP_IDS.filter((id) => APPS[id]!.positionId === c.position && waits(id));
      if (blocking.length > 0) refuse(WAITING, blocking.some((id) => apps[id]!.stage === "triage") ? "refused: waiting in triage" : "refused: waiting in phases");
      else {
        added += 1;
        states.add(paths[c.position]!.length === 0 ? "added to an empty path" : "added after the last phase");
        if (c.name !== c.name.trim()) states.add("name trimmed");
        paths[c.position]!.push({ label: `added-${added}`, name: c.name.trim(), type: c.type });
        result = { phaseId: `added-${added}` };
      }
    } else {
      const seed = APPS[c.app]!;
      const a = apps[c.app]!;
      const path = paths[seed.positionId]!;
      const owner = OWNERS[seed.positionId] === c.actor;
      const notOwner = () => refuse(NOT_OWNER, c.actor === "ada" ? "refused: admin" : "refused: not the responsible");
      const refs = { applicationId: c.app, candidateId: `c-${c.app}`, positionId: seed.positionId };
      if (c.kind === "advance") {
        const target = path[c.rank];
        const row = target && a.phases[target.label];
        if (!row) refuse(PHASE_NOT_FOUND, "refused: phase not reached");
        else {
          if (!owner) notOwner();
          if (CLOSED_STAGES.includes(a.stage)) refuse(CLOSED, "refused: closed");
          if (row.status !== "awaiting_decision") refuse(NOT_READY, "refused: not ready");
          if (errors.length === 0) {
            Object.assign(row, { status: "advanced", outcome: "advance", decidedBy: c.actor, decidedAt: i });
            const next = path[c.rank + 1];
            if (!next) states.add("avanti on the last phase");
            else {
              states.add(next.label.startsWith("added") ? "avanti entered an added phase" : "avanti entered the next phase");
              a.phases[next.label] ??= entered("pending");
            }
            result = { ...refs, applicationPhaseId: `${c.app} @ ${target.label}`, nextApplicationPhaseId: next ? `${c.app} @ ${next.label}` : null, stage: a.stage };
          }
        }
      } else {
        if (!owner) notOwner();
        if (CLOSED_STAGES.includes(a.stage)) refuse(CLOSED, "refused: closed");
        else if (a.stage === "triage") refuse(IN_TRIAGE, "refused: in triage");
        if (!ACTIVE_REASONS.has(c.reason)) refuse(BAD_REASON, c.reason === "missing" ? "refused: unknown reason" : "refused: inactive reason");
        /** The current phase: the last reached phase not advanced, else the last reached */
        const reached = path.filter((p) => a.phases[p.label]);
        const current = reached.findLast((p) => a.phases[p.label]!.status !== "advanced") ?? reached.at(-1);
        if (current && a.phases[current.label]!.status === "advanced") refuse(AFTER_LAST, "refused: after the last phase");
        if (errors.length === 0) {
          if (!current) states.add("stop with no phase reached");
          else {
            const row = a.phases[current.label]!;
            if (row.status === "pending") states.add("stop on a pending phase");
            const later = reached.filter((p) => path.indexOf(p) > path.indexOf(current));
            if (later.length > 0) states.add("stop below an advanced phase");
            if (reached.filter((p) => a.phases[p.label]!.status !== "advanced").length > 1) states.add("stop on the last reached phase not advanced");
            Object.assign(row, { status: "stopped", outcome: "stop", reasonId: c.reason, note: c.note ?? null, decidedBy: c.actor, decidedAt: i });
            // The interview of the stopped phase that has not ended is cancelled, with its open exercise attempt
            const session = seed.session?.phase === current.label ? a.sessions[`s-${c.app}`] : undefined;
            if (session && ["scheduled", "in_progress"].includes(session.status)) {
              if (session.status === "scheduled") states.add("stop cancels a scheduled interview");
              session.status = "cancelled";
              if (session.attempt === "pending" || session.attempt === "in_progress") {
                states.add(session.attempt === "pending" ? "stop cancels a pending attempt" : "stop cancels an attempt in progress");
                session.attempt = "cancelled";
              } else if (session.attempt) states.add("stop keeps a finished attempt");
            }
          }
          result = { ...refs, applicationPhaseId: current ? `${c.app} @ ${current.label}` : null };
          states.add(c.note === undefined ? "stop without a note" : "stop with a note");
          Object.assign(a, { stage: "rejected", stageChangedAt: i });
        }
      }
    }
    steps.push({ outcome: errors.length > 0 ? { accepted: false, errors } : { accepted: true, result }, world: snapshot() });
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
    candidate: APP_IDS.map((id) => ({ id: `c-${id}`, firstName: id, lastName: "Neri" })),
    reason: [
      { id: "r1", label: "Non adatto", isActive: true },
      { id: "r2", label: "Ritirato", isActive: false },
    ],
    position: POSITIONS.map((id) => ({ id, title: "Dev", ownerId: OWNERS[id], engagementType: "internal", status: "open" })),
    positionPhase: POSITIONS.flatMap((id) => PATHS[id].map((p) => ({ ...p, positionId: id }))),
    application: APP_IDS.map((id) => ({
      id,
      candidateId: `c-${id}`,
      positionId: APPS[id]!.positionId,
      stage: APPS[id]!.stage,
      decision: APPS[id]!.decision,
      createdAt: new Date(),
      stageChangedAt: new Date(),
    })),
    applicationPhase: APP_IDS.flatMap((id) =>
      Object.entries(APPS[id]!.phases).map(([positionPhaseId, status]) => ({
        id: `${id} @ ${positionPhaseId}`,
        applicationId: id,
        positionPhaseId,
        status,
        outcome: null,
        reasonId: null,
        note: null,
        decidedBy: null,
        decidedAt: null,
        enteredAt: new Date(),
      })),
    ),
    phasePreparation: PREPARED.map((id) => ({ id: `prep-${id}`, positionPhaseId: id, version: 0 })),
    exercise: PREPARED.map((id) => ({ id: `ex-${id}`, title: "Esercizio", positionId: "pu", positionPhaseId: id, createdBy: "olga", createdAt: new Date(BASE) })),
    phaseSession: APP_IDS.flatMap((id) => {
      const session = APPS[id]!.session;
      return session
        ? [{ id: `s-${id}`, applicationPhaseId: `${id} @ ${session.phase}`, status: session.status, scheduledAt: new Date(BASE), durationMinutes: 60, meetingUrl: null, createdBy: "olga", sequence: 0, startedAt: null, endedAt: null }]
        : [];
    }),
    exerciseAttempt: APP_IDS.flatMap((id) => {
      const session = APPS[id]!.session;
      return session?.attempt ? [{ id: `x-${id}`, phaseSessionId: `s-${id}`, token: `t-${id}`, status: session.attempt, completedAt: null }] : [];
    }),
  });
}

type StepObserved = { accepted: boolean; error?: string; crash?: boolean; result?: unknown; world: World };

/** Labels new path rows in the order they appear: added-1, added-2, … */
function reader() {
  const labels = new Map<string, string>(POSITIONS.flatMap((p) => PATHS[p].map((r) => [r.id, r.id] as const)));
  let added = 0;
  return (): { world: World; names: Map<string, string> } => {
    const db = memoryPrisma.snapshot();
    for (const p of db.positionPhase ?? []) if (!labels.has(p.id as string)) labels.set(p.id as string, `added-${++added}`);
    /** Production ids as the model names them: a path phase by its label, an application phase as "a1 @ pA" */
    const names = new Map<string, string>([
      ...labels,
      ...(db.applicationPhase ?? []).map((p) => [p.id as string, `${p.applicationId as string} @ ${labels.get(p.positionPhaseId as string) ?? String(p.positionPhaseId)}`] as const),
    ]);
    const paths = Object.fromEntries(
      POSITIONS.map((positionId) => {
        const rows = (db.positionPhase ?? []).filter((p) => p.positionId === positionId).sort((a, b) => (a.order as number) - (b.order as number));
        const orders = rows.map((r) => r.order as number);
        const ordered = orders.every((o, k) => Number.isFinite(o) && (k === 0 || o > orders[k - 1]!));
        return [positionId, { rows: rows.map((r) => ({ label: labels.get(r.id as string)!, name: r.name as string, type: r.type as string })), ordered }];
      }),
    );
    const apps = Object.fromEntries(
      (db.application ?? []).map((a) => [
        a.id as string,
        {
          stage: a.stage as string,
          stageChangedAt: stepOf(a.stageChangedAt) as number | null,
          phases: Object.fromEntries(
            (db.applicationPhase ?? [])
              .filter((p) => p.applicationId === a.id)
              .map((p) => [
                labels.get(p.positionPhaseId as string) ?? `unknown ${String(p.positionPhaseId)}`,
                {
                  status: p.status as string,
                  outcome: (p.outcome as string | null | undefined) ?? null,
                  reasonId: (p.reasonId as string | null | undefined) ?? null,
                  note: (p.note as string | null | undefined) ?? null,
                  decidedBy: (p.decidedBy as string | null | undefined) ?? null,
                  decidedAt: stepOf(p.decidedAt) as number | null,
                },
              ]),
          ),
          sessions: Object.fromEntries(
            (db.phaseSession ?? [])
              .filter((x) => (db.applicationPhase ?? []).some((p) => p.id === x.applicationPhaseId && p.applicationId === a.id))
              .map((x) => [
                x.id as string,
                { status: x.status as string, attempt: ((db.exerciseAttempt ?? []).find((t) => t.phaseSessionId === x.id)?.status as string | undefined) ?? null },
              ]),
          ),
        },
      ]),
    );
    const prepared = [
      ...(db.phasePreparation ?? []).map((x) => `${labels.get(x.positionPhaseId as string) ?? String(x.positionPhaseId)} preparation`),
      ...(db.exercise ?? []).filter((x) => x.positionPhaseId).map((x) => `${labels.get(x.positionPhaseId as string) ?? String(x.positionPhaseId)} exercise`),
    ].sort();
    return { world: { apps, paths, prepared }, names };
  };
}

/** The position's path phases as stored, by order */
function pathOf(positionId: string): string[] {
  return (memoryPrisma.snapshot().positionPhase ?? [])
    .filter((p) => p.positionId === positionId)
    .sort((a, b) => (a.order as number) - (b.order as number))
    .map((p) => p.id as string);
}

/** The application phase of the path's phase at the given rank, by the stored order */
function phaseAt(appId: string, rank: number): string {
  const db = memoryPrisma.snapshot();
  const target = pathOf(APPS[appId]!.positionId)[rank];
  const row = target === undefined ? undefined : (db.applicationPhase ?? []).find((p) => p.applicationId === appId && p.positionPhaseId === target);
  return (row?.id as string | undefined) ?? "missing";
}

async function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(BASE);
  try {
    seed();
    const read = reader();
    for (const [i, c] of plan.commands.entries()) {
      vi.setSystemTime(BASE + (i + 1) * MINUTE);
      const as = (id: string) => ({ userId: id, role: id === "ada" ? ("admin" as const) : ("user" as const) });
      let outcome: Omit<StepObserved, "world">;
      try {
        const result =
          c.kind === "advance"
            ? await advanceApplicationPhase(as(c.actor), { applicationPhaseId: phaseAt(c.app, c.rank) })
            : c.kind === "stop"
              ? await stopApplication(as(c.actor), { applicationId: c.app, reasonId: c.reason, ...(c.note === undefined ? {} : { note: c.note }) })
              : c.kind === "add"
                ? await addPositionPhase(as(OWNERS[c.position]), c.position, { name: c.name, type: c.type })
                : c.kind === "edit"
                  ? await updatePositionPhase(as(OWNERS[c.position]), pathOf(c.position)[c.rank] ?? "missing", { name: c.name, type: c.type })
                  : c.kind === "remove"
                    ? await removePositionPhase(as(OWNERS[c.position]), pathOf(c.position)[c.rank] ?? "missing")
                    : await reorderPositionPhases(as(OWNERS[c.position]), c.position, permute(pathOf(c.position), c.perm));
        outcome = { accepted: true, result };
      } catch (error) {
        outcome = { accepted: false, error: String((error as Error).message ?? error), crash: !(error instanceof UserError) };
      }
      const { world, names } = read();
      const result = outcome.result as Record<string, unknown> | undefined;
      observe(`step ${i}`, {
        ...outcome,
        result: result && Object.fromEntries(Object.entries(result).map(([key, value]) => [key, typeof value === "string" ? (names.get(value) ?? value) : value])),
        world,
      });
    }
  } finally {
    vi.useRealTimers();
  }
}

// ---------------------------------------------------------------- checks

/** Acceptance and its reason, then every path and every application after the step */
function checkOf(law: string, results = false) {
  return (_plan: Plan, trace: ReadonlyArray<Observation>, expected: Expected): Verdict => {
    for (const o of trace) {
      const seen = o.value as StepObserved;
      const want = expected.steps[Number(o.checkpoint.slice(5))]!;
      if (seen.crash) return violation(o.checkpoint, `crashed: ${seen.error}`, law);
      const verdict =
        differs(`${o.checkpoint} accepted`, law, seen.accepted, want.outcome.accepted) ??
        (!want.outcome.accepted && !want.outcome.errors!.includes(seen.error!) ? violation(`${o.checkpoint} error`, `${seen.error} is none of ${want.outcome.errors!.join(" | ")}`, law) : undefined) ??
        (results && want.outcome.result !== undefined ? differs(`${o.checkpoint} result`, law, seen.result, want.outcome.result) : undefined) ??
        differs(`${o.checkpoint} paths`, law, seen.world.paths, want.world.paths) ??
        differs(`${o.checkpoint} prepared`, law, seen.world.prepared, want.world.prepared) ??
        differs(`${o.checkpoint} applications`, law, seen.world.apps, want.world.apps);
      if (verdict) return verdict;
    }
    return pass;
  };
}

const LAWS = {
  who: "only the responsible gives avanti or stop",
  records: "avanti and stop records",
  phase: "a new phase",
  interview: "stop ends the interview",
  results: "command results",
  edit: "an edited phase",
  remove: "a removed phase",
  reorder: "a reordered path",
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

describe("avanti, stop and a new phase", () => {
  oracleProperty({
    owns: ["lib/services/application-phases.ts#advanceApplicationPhase", "lib/services/application-phases.ts#stopApplication"],
    id: "phase-decisions/who",
    ...common,
    law: {
      statement:
        'For every avanti or stop, only the responsible of the application\'s position gives it; an admin, another responsible or an interviewer is refused with "Solo il responsabile della posizione può decidere", and nothing changes.',
      authority: AUTHORITY,
      limits: "Four actors: the positions' two responsibles, an admin and an interviewer.",
    },
    check: checkOf(LAWS.who),
    calibrations: [{ name: "the admin gives avanti", law: LAWS.who, history: { constructed: "avanti and stop refused" }, corrupt: (trace) => editStep(trace, 0, accept) }],
  });

  oracleProperty({
    owns: [
      "lib/services/application-phases.ts#advanceApplicationPhase",
      "lib/services/application-phases.ts#stopApplication",
      "lib/services/reasons.ts#requireActiveReason",
    ],
    id: "phase-decisions/records",
    ...common,
    law: {
      statement:
        "For every accepted avanti or stop, the phase records its outcome, the reason and note as entered (none when not given; avanti takes neither), who decided and when; stop also sets the application's stage to rejected and stamps its change time; a stop with an unknown or inactive reason is refused and nothing changes.",
      authority: AUTHORITY,
      limits: "One active, one inactive and one unknown reason; no sessions seeded.",
    },
    check: checkOf(LAWS.records),
    calibrations: [
      {
        name: "a note stored when none was given",
        law: LAWS.records,
        history: { constructed: "avanti and stop by the responsible" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void (seen.world.apps.a4!.phases.pA!.note = "")),
      },
      {
        name: "a stop that leaves the stage unchanged",
        law: LAWS.records,
        history: { constructed: "avanti and stop by the responsible" },
        corrupt: (trace) => editStep(trace, 3, (seen) => void Object.assign(seen.world.apps.a1!, { stage: "in_phases", stageChangedAt: null })),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/position-phases.ts#addPositionPhase"],
    id: "phase-decisions/new-phase",
    ...common,
    law: {
      statement:
        "For every phase added to a path, it goes after the last phase, with the name (as the form trims it) and type entered; it is refused while an application of the position waits for its final decision (last phase advanced, no decision, not closed), and nothing changes.",
      authority: AUTHORITY,
      limits: "Added by the position's responsible only; three paths: three phases stored out of order, one phase, none.",
    },
    check: checkOf(LAWS.phase),
    calibrations: [
      {
        name: "the new phase placed before the last",
        law: LAWS.phase,
        history: { constructed: "phases added" },
        corrupt: (trace) =>
          editStep(trace, 0, (seen) => {
            const rows = seen.world.paths.pos!.rows;
            rows.splice(rows.length - 2, 0, rows.pop()!);
          }),
      },
      {
        name: "a phase added while an application put back to triage waits",
        law: LAWS.phase,
        history: { constructed: "phases added" },
        corrupt: (trace) => editStep(trace, 4, (seen) => void (accept(seen), seen.world.paths.pw!.rows.push({ label: "added-4", name: "Extra", type: "final" }))),
      },
    ],
  });
});

describe("what stop ends and what the commands return", () => {
  oracleProperty({
    owns: ["lib/services/application-phases.ts#stopApplication"],
    id: "phase-decisions/stop-ends-interview",
    ...common,
    law: {
      statement:
        "For every accepted stop, the active session of the stopped phase is cancelled, and so is its exercise attempt while pending or in progress; an attempt the candidate finished keeps its status.",
      authority: AUTHORITY,
      limits: "One session per application, scheduled or in progress, with its attempt pending, in progress, finished or absent.",
    },
    check: checkOf(LAWS.interview),
    calibrations: [
      {
        name: "a pending attempt left open by the stop",
        law: LAWS.interview,
        history: { constructed: "stop ends the interview" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.world.apps.a10!.sessions["s-a10"]!.attempt = "pending")),
      },
    ],
  });

  oracleProperty({
    owns: [
      "lib/services/application-phases.ts#advanceApplicationPhase",
      "lib/services/application-phases.ts#stopApplication",
      "lib/services/position-phases.ts#addPositionPhase",
      "lib/services/position-phases.ts#updatePositionPhase",
      "lib/services/position-phases.ts#removePositionPhase",
    ],
    id: "phase-decisions/results",
    ...common,
    law: {
      statement:
        "For every accepted command: avanti returns the application, candidate, position, the phase decided, the phase entered (none after the last) and the stage; stop returns the application, candidate, position and the phase stopped (none when no phase was reached); a new phase returns the phase created; an edited or removed phase returns its position.",
      authority: `${AUTHORITY} Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: an edited or removed phase returns its position.`,
      limits: "Ids are compared by what they name: a path phase by its label, an application phase by its application and path phase.",
    },
    check: checkOf(LAWS.results, true),
    calibrations: [
      {
        name: "avanti naming no phase entered",
        law: LAWS.results,
        history: { constructed: "avanti and stop by the responsible" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void ((seen.result as Record<string, unknown>).nextApplicationPhaseId = null)),
      },
      {
        name: "a stop naming the wrong candidate",
        law: LAWS.results,
        history: { constructed: "avanti and stop by the responsible" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void ((seen.result as Record<string, unknown>).candidateId = "c-a1")),
      },
      {
        name: "a new phase naming another phase",
        law: LAWS.results,
        history: { constructed: "phases added" },
        corrupt: (trace) => editStep(trace, 1, (seen) => void ((seen.result as Record<string, unknown>).phaseId = "added-1")),
      },
      {
        name: "an edit naming no position",
        law: LAWS.results,
        history: { constructed: "path edited" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.result = undefined)),
      },
      {
        name: "a removal naming another position",
        law: LAWS.results,
        history: { constructed: "path edited" },
        corrupt: (trace) => editStep(trace, 3, (seen) => void ((seen.result as Record<string, unknown>).positionId = "pos")),
      },
    ],
  });
});

describe("editing a path", () => {
  oracleProperty({
    owns: ["lib/services/position-phases.ts#updatePositionPhase"],
    id: "phase-decisions/edit",
    ...common,
    law: {
      statement: "For every phase edited, it stores the name (as the form trims it) and type entered, reached or not; an unknown phase is refused; nothing else changes.",
      authority: PATH_AUTHORITY,
      limits: "Edited by the position's responsible only.",
    },
    check: checkOf(LAWS.edit),
    calibrations: [
      {
        name: "the name stored untrimmed",
        law: LAWS.edit,
        history: { constructed: "path edited" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void (seen.world.paths.pu!.rows[0]!.name = NAMES[1])),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/position-phases.ts#removePositionPhase"],
    id: "phase-decisions/remove",
    ...common,
    law: {
      statement: "For every phase removed, it leaves the path with its preparation and exercise; it is refused once an application reached it, and an unknown phase is refused; refused, nothing changes.",
      authority: PATH_AUTHORITY,
      limits: "Removed by the position's responsible only; the preparation and exercise go by the database's cascade.",
    },
    check: checkOf(LAWS.remove),
    calibrations: [
      {
        name: "a reached phase removed",
        law: LAWS.remove,
        history: { constructed: "path edited" },
        corrupt: (trace) => editStep(trace, 4, (seen) => void (accept(seen), seen.world.paths.pos!.rows.shift())),
      },
      {
        name: "the exercise left behind",
        law: LAWS.remove,
        history: { constructed: "path edited" },
        corrupt: (trace) => editStep(trace, 3, (seen) => void seen.world.prepared.push("u1 exercise")),
      },
    ],
  });

  oracleProperty({
    owns: ["lib/services/position-phases.ts#reorderPositionPhases"],
    id: "phase-decisions/reorder",
    ...common,
    law: {
      statement:
        "For every reorder, the path takes exactly the order sent; it is refused when the list is not exactly the position's phases, or when it changes which phases come before a phase an application reached; refused, nothing changes.",
      authority: PATH_AUTHORITY,
      limits: "The orders are compared by the path they give and by being distinct numbers, not by their values.",
    },
    check: checkOf(LAWS.reorder),
    calibrations: [
      {
        name: "a reached phase moved",
        law: LAWS.reorder,
        history: { constructed: "path reordered" },
        corrupt: (trace) => editStep(trace, 2, (seen) => void (accept(seen), seen.world.paths.pos!.rows.splice(1, 2, seen.world.paths.pos!.rows[2]!, seen.world.paths.pos!.rows[1]!))),
      },
      {
        name: "the path left in its old order",
        law: LAWS.reorder,
        history: { constructed: "path reordered" },
        corrupt: (trace) => editStep(trace, 0, (seen) => void seen.world.paths.pu!.rows.reverse()),
      },
    ],
  });
});

describe("reads of phase decisions", () => {
  oracleProperty({
    owns: [
      "lib/services/application-phases.ts#advanceApplicationPhase",
      "lib/services/application-phases.ts#stopApplication",
      "lib/services/position-phases.ts#addPositionPhase",
    ],
    ...projectedReads({ id: "phase-decisions/projected-reads", histories, resolve, driver }),
    check: checkProjectedReads,
  });
});
