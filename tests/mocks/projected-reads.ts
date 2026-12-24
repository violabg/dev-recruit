/**
 * The law that reads ask only for what they use, shared by the oracles that
 * drive services on the in-memory database (memory-prisma.ts). Each such
 * oracle adds one property built here from its own histories and driver,
 * with its own literal `owns` list:
 *
 * ```ts
 * oracleProperty({ owns: ["lib/services/x.ts#f"], ...projectedReads({ id: "x/projected-reads", histories, resolve, driver }), check: checkProjectedReads });
 * ```
 *
 * For every history, every read the owned services make (`findUnique`,
 * `findFirst`, `findMany`, and each relation a read follows) names the
 * columns it needs with `select`, and limits its rows with a `where` that
 * filters something (or a `take`), unless the function uses every column
 * (`wholeRows`) or every row (`allRows`), each listed with why. A write
 * (`create`, `update`, `upsert`, `delete`) whose returned row the function
 * reads is a read of that row: it names its columns too. A read
 * without `select`, with `include`, or a relation read as `true` fetches
 * every column; a read with no `where`, `where: {}`, or a filter that is
 * itself empty (`id: {}`) reads the whole table. A relation a read follows
 * to many rows is limited the same way (a `where` or a `take`) unless the
 * function uses every related row: those reads are listed once for all
 * oracles in EVERY_RELATED, each with why. None of these shows in a result:
 * only the database's work and what it sends grow. The driver runs the
 * oracle's own history, then observes every read the database answered,
 * each marked when it fetched every column and when it read a whole table;
 * the model is the reads allowed to; the check rejects any other.
 *
 * Limits: whether the named columns and the filter are the narrowest the
 * function needs is not judged, only that the read names them; a write
 * whose returned row nobody reads is not judged, since Prisma returns it
 * anyway; a relation to one row is limited by the relation.
 */
import { pass, violation } from "@tanstack/oracles";
import type { Calibration, GeneratedHistories, Observation, Verdict } from "@tanstack/oracles";
import { memoryPrisma } from "./memory-prisma";

export const PROJECTED_READS_LAW = "narrow reads";

const AUTHORITY =
  "Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13: every read a service makes names the columns it needs (select), unless the function uses the whole row; every read is limited by a filter, except listed full-table reads; and the last gap, a write returning its whole row, is closed too; a read that uses one row of a relation fetches one.";

/**
 * Relation reads that fetch every related row because the function uses
 * every one of them, for every oracle: `file#function: model.method >
 * relation`.
 */
const EVERY_RELATED: Record<string, string> = {
  "lib/data/applications.ts#getActionCenterData: application.findMany > phases": "the queues follow every phase, session, panel and feedback of the applications they list",
  "lib/data/applications.ts#getActionCenterData: phaseSession.findMany > feedbacks": "the queues follow every phase, session, panel and feedback of the applications they list",
  "lib/data/applications.ts#getActionCenterData: phaseSession.findMany > interviewers": "the queues follow every phase, session, panel and feedback of the applications they list",
  "lib/data/applications.ts#getActionCenterData: position.findMany > phases": "the queues follow every phase, session, panel and feedback of the applications they list",
  "lib/data/applications.ts#getApplicationDetail: application.findUnique > phases": "the page shows every phase, session, panel member and feedback item of the application",
  "lib/data/applications.ts#getApplicationDetail: application.findUnique > phases > sessions": "the page shows every phase, session, panel member and feedback item of the application",
  "lib/data/applications.ts#getApplicationDetail: application.findUnique > phases > sessions > exerciseAttempt > exercise > exerciseQuestions": "the page shows every answer beside the points and the AI proposals",
  "lib/data/applications.ts#getApplicationDetail: application.findUnique > phases > sessions > feedbacks > items": "the page shows every phase, session, panel member and feedback item of the application",
  "lib/data/applications.ts#getApplicationDetail: application.findUnique > phases > sessions > interviewers": "the page shows every phase, session, panel member and feedback item of the application",
  "lib/data/applications.ts#getApplicationDetail: application.findUnique > position > phases": "the page shows every phase, session, panel member and feedback item of the application",
  "lib/data/applications.ts#getApplicationsByPosition: application.findMany > phases": "each card's next turn reads every phase, session and panel of the application",
  "lib/data/applications.ts#getApplicationsByPosition: application.findMany > phases > sessions": "each card's next turn reads every phase, session and panel of the application",
  "lib/data/applications.ts#getApplicationsByPosition: application.findMany > phases > sessions > interviewers": "each card's next turn reads every phase, session and panel of the application",
  "lib/data/exercise-attempts.ts#getExerciseAttemptByToken: exerciseAttempt.findUnique > exercise > exerciseQuestions": "the candidate answers every question of the exercise",
  "lib/data/sessions.ts#getSessionLive: sessionFeedback.findMany > items": "the live view shows every item of the feedback",
  "lib/data/sessions.ts#getSessionLive: sessionFeedback.findUnique > items": "the live view shows every item of the feedback",
  "lib/data/sessions.ts#getSessionLive: exerciseAttempt.findUnique > exercise > exerciseQuestions": "the live view shows every question of the exercise",
  "lib/data/sessions.ts#readSessionPreparation: phaseSession.findUnique > applicationPhase > positionPhase > exercises": "the preparation shows the whole panel, every question and the phase's exercises",
  "lib/data/sessions.ts#readSessionPreparation: phaseSession.findUnique > applicationPhase > positionPhase > exercises > exerciseQuestions": "the preparation shows the whole panel, every question and the phase's exercises",
  "lib/data/sessions.ts#readSessionPreparation: phaseSession.findUnique > interviewers": "the preparation shows the whole panel, every question and the phase's exercises",
  "lib/data/sessions.ts#readSessionPreparation: phaseSession.findUnique > questions": "the preparation shows the whole panel, every question and the phase's exercises",
  "lib/services/access.ts#assertPhasePreparer: positionPhase.findUnique > preparation > interviewers": "the actor is checked against every default interviewer of the phase",
  "lib/services/admin-corrections.ts#adminDeleteCandidate: candidate.findUnique > applications": "every position of the candidate's applications is recorded in the history",
  "lib/services/admin-corrections.ts#adminDeleteQuestion: question.findUnique > exerciseQuestions": "every exercise that uses the question is recorded in the history",
  "lib/services/admin-corrections.ts#adminUpdateCandidate: candidate.findUnique > applications": "every position of the candidate's applications is recorded in the history",
  "lib/services/application-phases.ts#refreshPhaseStatus: applicationPhase.findUnique > sessions": "the phase status follows every session, its panel and its feedback",
  "lib/services/application-phases.ts#refreshPhaseStatus: applicationPhase.findUnique > sessions > feedbacks": "the phase status follows every session, its panel and its feedback",
  "lib/services/application-phases.ts#refreshPhaseStatus: applicationPhase.findUnique > sessions > interviewers": "the phase status follows every session, its panel and its feedback",
  "lib/services/exercise-attempts.ts#startExerciseAttempt: exercise.findUnique > exerciseQuestions": "a codebase-only exercise is told by the types of all its questions",
  "lib/services/exercise-scores.ts#openScoring: exerciseAttempt.findUnique > exercise > exerciseQuestions": "the points are checked against every question of the exercise",
  "lib/services/phase-preparations.ts#savePhasePreparation: phasePreparation.findUnique > interviewers": "the default interviewers are compared one by one",
  "lib/services/session-exercises.ts#openSessionExercise: phaseSession.findUnique > interviewers": "the actor is checked against the whole panel",
  "lib/services/session-feedback.ts#createFeedbackDrafts: phasePreparation.findUnique > items": "every panel member gets a draft with every checklist item and question",
  "lib/services/session-feedback.ts#createFeedbackDrafts: phaseSession.findUnique > interviewers": "every panel member gets a draft with every checklist item and question",
  "lib/services/session-feedback.ts#createFeedbackDrafts: phaseSession.findUnique > questions": "every panel member gets a draft with every checklist item and question",
  "lib/services/sessions.ts#loadSession: phaseSession.findUnique > interviewers": "the session carries its whole panel",
};

type Read = { read: string; whole: boolean; unbounded: boolean; everyRelated: boolean };
type Allowed = { wholeRows: string[]; allRows: string[]; everyRelated: string[] };

/** An allowed entry names a function (`lib/x.ts#f`, all its reads) or one of its reads (`lib/x.ts#f: model.method`) */
const allows = (allowed: string[], read: string) => allowed.some((a) => read === a || read.startsWith(`${a}: `));

const readsOf = (trace: ReadonlyArray<Observation>) => (trace.find((o) => o.checkpoint === "reads")?.value ?? []) as Read[];

/** The check: no read outside the allowed ones (the model) fetched every column or read a whole table */
export function checkProjectedReads(_plan: unknown, trace: ReadonlyArray<Observation>, allowed: Allowed): Verdict {
  for (const r of readsOf(trace)) {
    if (r.whole && !allows(allowed.wholeRows, r.read)) return violation("reads", `${r.read} fetched every column`, PROJECTED_READS_LAW);
    if (r.unbounded && !allows(allowed.allRows, r.read)) return violation("reads", `${r.read} read the whole table`, PROJECTED_READS_LAW);
    if (r.everyRelated && !allows(allowed.everyRelated, r.read)) return violation("reads", `${r.read} fetched every related row`, PROJECTED_READS_LAW);
  }
  return pass;
}

/** The trace with the first read that `pick` finds changed by `edit`: the shape of a mutant that drops part of a read */
const corruptRead = (trace: ReadonlyArray<Observation>, pick: (r: Read) => boolean, edit: (r: Read) => Read) => {
  const reads = readsOf(trace);
  const at = reads.findIndex(pick);
  if (at < 0) return undefined;
  const next = reads.map((r, i) => (i === at ? edit(r) : r));
  return trace.map((o) => (o.checkpoint === "reads" ? { ...o, value: next } : o));
};

export function projectedReads<THistory, TPlan>(base: {
  id: string;
  histories: GeneratedHistories<THistory>;
  resolve: (history: THistory) => TPlan;
  driver: (plan: TPlan, observe: (checkpoint: string, value: unknown) => void) => Promise<void> | void;
  /** Functions (`lib/x.ts#f`) or their reads (`lib/x.ts#f: model.method`) that may fetch every column, each with why it uses the whole row */
  wholeRows?: Record<string, string>;
  /** The same, for reads that may read a whole table, each with why it uses every row */
  allRows?: Record<string, string>;
}) {
  const allowed: Allowed = { wholeRows: Object.keys(base.wholeRows ?? {}), allRows: Object.keys(base.allRows ?? {}), everyRelated: Object.keys(EVERY_RELATED) };
  const constructed = (base.histories.constructed ?? []).map((c) => ({ ...c, enters: ["reads made"] }));
  const calibrations: Array<Calibration<THistory, TPlan>> = [
    {
      name: "a narrowed read fetching every column",
      law: PROJECTED_READS_LAW,
      history: { constructed: constructed[0]!.name },
      // One read that named its columns loses its select
      corrupt: (trace) => corruptRead(trace, (r) => !r.whole && !allows(allowed.wholeRows, r.read), (r) => ({ ...r, whole: true })),
    },
    {
      name: "a filtered read reading the whole table",
      law: PROJECTED_READS_LAW,
      history: { constructed: constructed[0]!.name },
      // One read that filtered its rows loses its where
      corrupt: (trace) => corruptRead(trace, (r) => !r.unbounded && !allows(allowed.allRows, r.read), (r) => ({ ...r, unbounded: true })),
    },
    {
      name: "a limited relation read fetching every related row",
      law: PROJECTED_READS_LAW,
      history: { constructed: constructed[0]!.name },
      // One read that limited its related rows loses its take or where
      corrupt: (trace) => corruptRead(trace, (r) => !r.everyRelated && !allows(allowed.everyRelated, r.read), (r) => ({ ...r, everyRelated: true })),
    },
  ];
  return {
    id: base.id,
    histories: {
      arbitrary: base.histories.arbitrary,
      states: ["reads made"],
      // The law needs only that the reads run: the oracle's own law reaches its states
      runs: Math.min(base.histories.runs, 25),
      fixedSeeds: base.histories.fixedSeeds,
      constructed,
      bases: 1,
    },
    resolve: base.resolve,
    model: () => allowed,
    reached: (_plan: TPlan, trace: ReadonlyArray<Observation>) => (readsOf(trace).length > 0 ? ["reads made"] : []),
    driver: async (plan: TPlan, observe: (checkpoint: string, value: unknown) => void) => {
      memoryPrisma.trackReads();
      try {
        await base.driver(plan, () => {});
        observe("reads", memoryPrisma.reads());
      } finally {
        memoryPrisma.untrackReads();
      }
    },
    law: {
      statement:
        "For every history, every read the owned services make, and every write whose returned row they read, names the columns it needs with select, unless the function uses the whole row; every read limits its rows with a filter, unless the function uses every row; and every relation it follows to many rows is limited too, unless the function uses every related row.",
      authority: AUTHORITY,
      limits:
        "Not whether the named columns and the filter are the narrowest needed; a write whose returned row nobody reads is not judged; a relation to one row is limited by the relation.",
    },
    calibrations,
  };
}
