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
 * itself empty (`id: {}`) reads the whole table. Neither shows in a result:
 * only the database's work and what it sends grow. The driver runs the
 * oracle's own history, then observes every read the database answered,
 * each marked when it fetched every column and when it read a whole table;
 * the model is the reads allowed to; the check rejects any other.
 *
 * Limits: whether the named columns and the filter are the narrowest the
 * function needs is not judged, only that the read names them; a write
 * whose returned row nobody reads is not judged, since Prisma returns it
 * anyway; a relation a read follows is limited by the relation.
 */
import { pass, violation } from "@tanstack/oracles";
import type { Calibration, GeneratedHistories, Observation, Verdict } from "@tanstack/oracles";
import { memoryPrisma } from "./memory-prisma";

export const PROJECTED_READS_LAW = "narrow reads";

const AUTHORITY =
  "Decisions by Paolo Bernardini (GitHub violabg), 2026-12-13: every read a service makes names the columns it needs (select), unless the function uses the whole row; every read is limited by a filter, except listed full-table reads; and the last gap, a write returning its whole row, is closed too.";

type Read = { read: string; whole: boolean; unbounded: boolean };
type Allowed = { wholeRows: string[]; allRows: string[] };

/** An allowed entry names a function (`lib/x.ts#f`, all its reads) or one of its reads (`lib/x.ts#f: model.method`) */
const allows = (allowed: string[], read: string) => allowed.some((a) => read === a || read.startsWith(`${a}: `));

const readsOf = (trace: ReadonlyArray<Observation>) => (trace.find((o) => o.checkpoint === "reads")?.value ?? []) as Read[];

/** The check: no read outside the allowed ones (the model) fetched every column or read a whole table */
export function checkProjectedReads(_plan: unknown, trace: ReadonlyArray<Observation>, allowed: Allowed): Verdict {
  for (const r of readsOf(trace)) {
    if (r.whole && !allows(allowed.wholeRows, r.read)) return violation("reads", `${r.read} fetched every column`, PROJECTED_READS_LAW);
    if (r.unbounded && !allows(allowed.allRows, r.read)) return violation("reads", `${r.read} read the whole table`, PROJECTED_READS_LAW);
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
  const allowed: Allowed = { wholeRows: Object.keys(base.wholeRows ?? {}), allRows: Object.keys(base.allRows ?? {}) };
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
        "For every history, every read the owned services make, and every write whose returned row they read, names the columns it needs with select, unless the function uses the whole row, and every read limits its rows with a filter, unless the function uses every row.",
      authority: AUTHORITY,
      limits:
        "Not whether the named columns and the filter are the narrowest needed; a write whose returned row nobody reads is not judged; a relation a read follows is limited by the relation.",
    },
    calibrations,
  };
}
