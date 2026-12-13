/**
 * The law that reads name their columns, shared by the oracles that drive
 * services on the in-memory database (memory-prisma.ts). Each such oracle
 * adds one property built here from its own histories and driver, with its
 * own literal `owns` list:
 *
 * ```ts
 * oracleProperty({ owns: ["lib/services/x.ts#f"], ...projectedReads({ id: "x/projected-reads", histories, resolve, driver }), check: checkProjectedReads });
 * ```
 *
 * For every history, every read the owned services make (`findUnique`,
 * `findFirst`, `findMany`, and each relation a read follows) names the
 * columns it needs with `select`, unless the function returns that whole row
 * to its caller: those reads are listed in `wholeRows`, each with the
 * function that returns it. A read without `select`, or with `include`, or a
 * relation read as `true`, fetches every column, which nobody sees in a
 * result: only the database's work and what it sends grow. The driver runs
 * the oracle's own history, then observes every read the database answered,
 * each marked when it fetched every column; the model is the list of reads
 * allowed to; the check rejects any other read that fetched every column.
 *
 * Limits: whether the named columns are the fewest the function needs is not
 * judged, only that a read names them; writes (`create`, `update`,
 * `upsert`, `delete`) return their row as Prisma does and are not judged;
 * an allowed read is allowed wherever that model and method is read.
 */
import { pass, violation } from "@tanstack/oracles";
import type { Calibration, GeneratedHistories, Observation, Verdict } from "@tanstack/oracles";
import { memoryPrisma } from "./memory-prisma";

export const PROJECTED_READS_LAW = "projected reads";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13: every read a service makes names the columns it needs (select), unless the function returns the whole row to its caller.";

type Read = { read: string; whole: boolean };

/** An allowed entry names a function (`lib/x.ts#f`, all its reads) or one of its reads (`lib/x.ts#f: model.method`) */
const allows = (allowed: string[], read: string) => allowed.some((a) => read === a || read.startsWith(`${a}: `));

const readsOf = (trace: ReadonlyArray<Observation>) => (trace.find((o) => o.checkpoint === "reads")?.value ?? []) as Read[];

/** The check: no read outside the allowed ones (the model) fetched every column */
export function checkProjectedReads(_plan: unknown, trace: ReadonlyArray<Observation>, allowed: string[]): Verdict {
  const whole = readsOf(trace).find((r) => r.whole && !allows(allowed, r.read));
  return whole ? violation("reads", `${whole.read} fetched every column`, PROJECTED_READS_LAW) : pass;
}

export function projectedReads<THistory, TPlan>(base: {
  id: string;
  histories: GeneratedHistories<THistory>;
  resolve: (history: THistory) => TPlan;
  driver: (plan: TPlan, observe: (checkpoint: string, value: unknown) => void) => Promise<void> | void;
  /** Functions (`lib/x.ts#f`) or their reads (`lib/x.ts#f: model.method`) that may fetch every column, each with why it uses the whole row */
  wholeRows?: Record<string, string>;
}) {
  const allowed = Object.keys(base.wholeRows ?? {});
  const constructed = (base.histories.constructed ?? []).map((c) => ({ ...c, enters: ["reads made"] }));
  const calibrations: Array<Calibration<THistory, TPlan>> = [
    {
      name: "a narrowed read fetching every column",
      law: PROJECTED_READS_LAW,
      history: { constructed: constructed[0]!.name },
      // The mutant shape: one read that named its columns loses its select
      corrupt: (trace) => {
        const reads = readsOf(trace);
        const narrowed = reads.findIndex((r) => !r.whole && !allows(allowed, r.read));
        if (narrowed < 0) return undefined;
        const next = reads.map((r, i) => (i === narrowed ? { ...r, whole: true } : r));
        return trace.map((o) => (o.checkpoint === "reads" ? { ...o, value: next } : o));
      },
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
      memoryPrisma.clearReads();
      await base.driver(plan, () => {});
      observe("reads", memoryPrisma.reads());
    },
    law: {
      statement:
        "For every history, every read the owned services make names the columns it needs with select, unless the function returns that whole row to its caller.",
      authority: AUTHORITY,
      limits:
        "Not whether the named columns are the fewest needed; writes return their row as Prisma does and are not judged; an allowed whole-row read is allowed wherever that model and method is read.",
    },
    calibrations,
  };
}
