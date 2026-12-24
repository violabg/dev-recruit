/**
 * History
 *
 * What changed outside the selection flow, and who changed it: transfers of a
 * position's responsible and the admin's corrections. A correction entry keeps
 * the values before and after of every row it touched, so it can be undone
 * while those rows still hold the values it left; the position's responsible
 * sees each correction of one of their applications until they mark it seen.
 * Domain logic only: no Next.js import.
 *
 * A correction of an application, or of anything inside one, records the
 * whole application: its phases, sessions, panels, questions, feedback,
 * exercise attempts and their evaluations. A correction of a position, a
 * phase of the path, a candidate, an exercise or a question records that row
 * only, so the deletion of one of those (which removes more rows) cannot be
 * undone.
 */

import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@/lib/prisma/client";
import type { PrismaClient } from "@/lib/prisma/client";
import { assertAdmin } from "./access";
import { assertNoActiveSession, isActiveSessionStatus } from "./active-session";
import { assertActorEnabled, type Actor } from "./actor";
import { findOrThrow } from "./find-or-throw";
import { UserError } from "./user-error";

type Db = PrismaClient | Prisma.TransactionClient;

export const REASON_MESSAGE = "Indica il motivo della correzione";
export const CORRECTION_NOT_FOUND_MESSAGE = "Correzione non trovata";
export const ALREADY_UNDONE_MESSAGE = "Correzione già annullata";
export const CHANGED_SINCE_MESSAGE =
  "I dati sono cambiati dopo la correzione: non si può annullare";
export const NOT_UNDOABLE_MESSAGE =
  "Questa eliminazione non si può annullare dallo storico";
export const NOT_RESPONSIBLE_MESSAGE =
  "Solo il responsabile della posizione può segnarla come vista";

/** Who corrects, and why */
export type Correction = { readonly actor: Actor; readonly reason: string };

/** Tables a correction can touch, parents before children */
const TABLES = [
  "position",
  "positionPhase",
  "candidate",
  "exercise",
  "question",
  "application",
  "applicationPhase",
  "phaseSession",
  "sessionInterviewer",
  "sessionPreparationItem",
  "sessionFeedback",
  "sessionFeedbackItem",
  "exerciseAttempt",
  "evaluation",
] as const;
export type Table = (typeof TABLES)[number];

/** The rows of an application, each with the parent table and key that hold it */
const APPLICATION_CHILDREN: ReadonlyArray<[Table, string, Table]> = [
  ["applicationPhase", "applicationId", "application"],
  ["phaseSession", "applicationPhaseId", "applicationPhase"],
  ["sessionInterviewer", "sessionId", "phaseSession"],
  ["sessionPreparationItem", "sessionId", "phaseSession"],
  ["sessionFeedback", "sessionId", "phaseSession"],
  ["sessionFeedbackItem", "feedbackId", "sessionFeedback"],
  ["exerciseAttempt", "phaseSessionId", "phaseSession"],
  ["evaluation", "exerciseAttemptId", "exerciseAttempt"],
];

/** Every row, by its table and key, that goes when its container is deleted */
const CONTAINERS: ReadonlyArray<[Table, string, Table]> = [
  ["application", "candidateId", "candidate"],
  ["application", "positionId", "position"],
  ["applicationPhase", "positionPhaseId", "positionPhase"],
  ["exerciseAttempt", "exerciseId", "exercise"],
  ...APPLICATION_CHILDREN,
];

/** Json columns: a null there is written back as the database null */
const JSON_COLUMNS: Partial<Record<Table, readonly string[]>> = {
  application: ["practicalInfo"],
  sessionFeedback: ["practicalInfo", "exerciseScores"],
  exerciseAttempt: ["answers"],
  evaluation: ["answerEvaluations"],
};

/** Set by the database on every write: never a value a correction chose */
const AUTOMATIC_COLUMNS = new Set(["updatedAt"]);

type Value =
  | null
  | boolean
  | number
  | string
  | Value[]
  | { [key: string]: Value };
type Row = Record<string, Value>;
/** Rows by table and id */
type Rows = Partial<Record<Table, Record<string, Row>>>;
/** Rows by table and id; null: the row does not exist on that side */
export type Side = Partial<Record<Table, Record<string, Row | null>>>;

/** What a correction touched: its kind, its target and the application it belongs to */
export type Target = {
  action: string;
  entity: Table;
  entityId: string;
  positionId: string | null;
  /** Set when the target is inside an application: the history then records the whole application */
  applicationId?: string | null;
};

type Delegate = {
  findMany(args: object): Promise<Record<string, unknown>[]>;
  create(args: object): Promise<unknown>;
  update(args: object): Promise<unknown>;
  deleteMany(args: object): Promise<unknown>;
};
const table = (db: Db, name: Table) =>
  (db as unknown as Record<Table, Delegate>)[name];

// ====================
// VALUES
// ====================

/** A cell as the history stores it: a date becomes `{ $date }`, so it comes back as a date */
const encode = (value: unknown): Value =>
  value instanceof Date ? { $date: value.toISOString() } : ((value ?? null) as Value);

function decode(name: Table, row: Row): Record<string, unknown> {
  const json = JSON_COLUMNS[name] ?? [];
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (value === null) return [key, json.includes(key) ? Prisma.DbNull : null];
      if (typeof value === "object" && "$date" in value) {
        return [key, new Date(String(value.$date))];
      }
      return [key, value];
    }),
  );
}

/** Equal values, whatever the order of an object's keys; a missing value is null */
const same = (a: Value | undefined, b: Value | undefined): boolean =>
  isDeepStrictEqual(a ?? null, b ?? null);

// ====================
// SNAPSHOTS
// ====================

const byId = (list: Record<string, unknown>[]): Record<string, Row> =>
  Object.fromEntries(
    list.map((row) => [
      String(row.id),
      Object.fromEntries(
        Object.entries(row).flatMap(([key, value]) =>
          AUTOMATIC_COLUMNS.has(key) ? [] : [[key, encode(value)]],
        ),
      ),
    ]),
  );

/** Every row the target's correction can change, as it is now */
async function rowsOf(db: Db, target: Target): Promise<Rows> {
  if (!target.applicationId) {
    return {
      [target.entity]: byId(
        await table(db, target.entity).findMany({
          where: { id: target.entityId },
        }),
      ),
    };
  }
  const rows: Rows = {
    application: byId(
      await db.application.findMany({ where: { id: target.applicationId } }),
    ),
  };
  for (const [child, key, parent] of APPLICATION_CHILDREN) {
    const parentIds = Object.keys(rows[parent] ?? {});
    rows[child] = parentIds.length
      ? byId(await table(db, child).findMany({ where: { [key]: { in: parentIds } } }))
      : {};
  }
  return rows;
}

/** The rows that differ, each side with only the columns that changed (whole rows when one side is missing) */
function difference(before: Rows, after: Rows): { before: Side; after: Side } {
  const out = { before: {} as Side, after: {} as Side };
  for (const name of TABLES) {
    const beforeRows = before[name];
    if (!beforeRows) continue;
    const afterRows = after[name]!;
    const ids = new Set([
      ...Object.keys(beforeRows),
      ...Object.keys(afterRows),
    ]);
    for (const id of ids) {
      const was = beforeRows[id] ?? null;
      const now = afterRows[id] ?? null;
      let pair: [Row | null, Row | null] | null;
      if (!was || !now) {
        pair = [was, now];
      } else {
        const changed = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter(
          (key) => !same(was[key], now[key]),
        );
        pair = changed.length
          ? [
              Object.fromEntries(changed.map((key) => [key, was[key] ?? null])),
              Object.fromEntries(changed.map((key) => [key, now[key] ?? null])),
            ]
          : null;
      }
      if (!pair) continue;
      (out.before[name] ??= {})[id] = pair[0];
      (out.after[name] ??= {})[id] = pair[1];
    }
  }
  return out;
}

// ====================
// CORRECTIONS
// ====================

type Author = { id: string; name: string };

async function authorOf(db: Db, by: Correction): Promise<Author> {
  await assertAdmin(db, by.actor);
  if (!by.reason.trim()) throw new UserError(REASON_MESSAGE);
  const user = await findOrThrow(
    db.user.findUnique({ where: { id: by.actor.userId }, select: { name: true } }),
    "Utente non trovato",
  );
  return { id: by.actor.userId, name: user.name };
}

/** Runs one correction's writes and records them as one history entry */
export type Recorder = <T>(target: Target, write: () => Promise<T>) => Promise<T>;

function recorder(db: Db, author: Author, by: Correction, undoOfId?: string): Recorder {
  return async (target, write) => {
    const before = await rowsOf(db, target);
    const result = await write();
    const change = difference(before, await rowsOf(db, target));
    await db.adminCorrection.create({
      data: {
        authorId: author.id,
        authorName: author.name,
        reason: by.reason.trim(),
        ...target,
        before: change.before as Prisma.InputJsonValue,
        after: change.after as Prisma.InputJsonValue,
        undoOfId: undoOfId ?? null,
      },
    });
    return result;
  };
}

/**
 * Starts an admin correction: refuses anyone but an enabled admin, and a
 * correction without a reason, before anything is read or written.
 */
export async function startCorrection(db: Db, by: Correction): Promise<Recorder> {
  return recorder(db, await authorOf(db, by), by);
}

/** Refuses to put back a row whose container neither exists nor comes back with it */
async function assertContainers(db: Db, back: Side): Promise<void> {
  const needed = new Map<Table, Set<string>>();
  for (const [child, key, container] of CONTAINERS) {
    for (const row of Object.values(back[child] ?? {})) {
      const id = row?.[key];
      if (!id || back[container]?.[String(id)]) continue;
      needed.set(container, (needed.get(container) ?? new Set()).add(String(id)));
    }
  }
  for (const [container, ids] of needed) {
    const found = await table(db, container).findMany({
      where: { id: { in: [...ids] } },
      select: { id: true },
    });
    if (found.length < ids.size) throw new UserError(CHANGED_SINCE_MESSAGE);
  }
}

/**
 * Undoes a correction: every row it touched gets back the values it had
 * before, as a new correction with its own reason. Refused when the entry was
 * already undone, when it deleted a row whose dependents it did not record,
 * when any of those rows changed since, when what contained a row to put back
 * is gone, or when a session would come back active beside another active one
 * of its phase.
 */
export async function undoCorrection(
  db: Db,
  by: Correction,
  correctionId: string,
): Promise<Target> {
  const author = await authorOf(db, by);
  const entry = await findOrThrow(
    db.adminCorrection.findUnique({
      where: { id: correctionId },
      select: {
        action: true,
        entity: true,
        entityId: true,
        positionId: true,
        applicationId: true,
        before: true,
        after: true,
      },
    }),
    CORRECTION_NOT_FOUND_MESSAGE,
  );
  const undone = await db.adminCorrection.findFirst({
    where: { undoOfId: correctionId },
    select: { id: true },
  });
  if (undone) throw new UserError(ALREADY_UNDONE_MESSAGE);

  const target: Target = {
    action: "undo",
    entity: entry.entity as Table,
    entityId: entry.entityId,
    positionId: entry.positionId,
    applicationId: entry.applicationId,
  };
  if (entry.action === "delete" && !entry.applicationId) {
    throw new UserError(NOT_UNDOABLE_MESSAGE);
  }

  const before = entry.before as Side;
  const after = entry.after as Side;
  const current = await rowsOf(db, target);
  for (const name of TABLES) {
    const afterRows = after[name];
    if (!afterRows) continue;
    const currentRows = current[name]!;
    for (const [id, left] of Object.entries(afterRows)) {
      const row = currentRows[id];
      const unchanged = left
        ? !!row &&
          Object.entries(left).every(
            ([key, value]) => same(row[key], value),
          )
        : !row;
      if (!unchanged) throw new UserError(CHANGED_SINCE_MESSAGE);
    }
  }
  await assertContainers(db, before);
  for (const [id, row] of Object.entries(before.phaseSession ?? {})) {
    if (!isActiveSessionStatus(row?.status)) continue;
    // A deleted session comes back whole; an updated one is still in its phase
    const session = { ...current.phaseSession![id], ...row };
    await assertNoActiveSession(db, String(session.applicationPhaseId), id);
  }

  return recorder(db, author, by, correctionId)(target, async () => {
    for (const name of [...TABLES].reverse()) {
      for (const [id, row] of Object.entries(before[name] ?? {})) {
        if (!row) await table(db, name).deleteMany({ where: { id } });
      }
    }
    for (const name of TABLES) {
      const beforeRows = before[name];
      if (!beforeRows) continue;
      const afterRows = after[name]!;
      for (const [id, row] of Object.entries(beforeRows)) {
        if (!row) continue;
        const data = decode(name, row);
        if (afterRows[id]) {
          await table(db, name).update({ where: { id }, data });
        } else {
          await table(db, name).create({ data });
        }
      }
    }
    for (const [id, row] of Object.entries(before.position ?? {})) {
      if (row && typeof row.ownerId === "string") {
        await recordTransfer(db, {
          positionId: id,
          fromId: String(after.position![id]!.ownerId),
          toId: row.ownerId,
          authorId: author.id,
        });
      }
    }
    return target;
  });
}

// ====================
// TRANSFERS AND NOTICES
// ====================

/** Records a change of the position's responsible; a save that keeps it records nothing */
export async function recordTransfer(
  db: Db,
  transfer: { positionId: string; fromId: string; toId: string; authorId: string },
): Promise<void> {
  if (transfer.fromId === transfer.toId) return;
  const users = await db.user.findMany({
    where: { id: { in: [transfer.fromId, transfer.toId, transfer.authorId] } },
    select: { id: true, name: true },
  });
  const nameOf = (id: string) => users.find((user) => user.id === id)!.name;
  await db.positionTransfer.create({
    data: {
      ...transfer,
      fromName: nameOf(transfer.fromId),
      toName: nameOf(transfer.toId),
      authorName: nameOf(transfer.authorId),
    },
  });
}

/** The position's current responsible marks a correction of one of their applications as seen */
export async function markCorrectionSeen(
  db: Db,
  actor: Actor,
  correctionId: string,
): Promise<void> {
  await assertActorEnabled(db, actor);
  const entry = await findOrThrow(
    db.adminCorrection.findUnique({
      where: { id: correctionId },
      select: { positionId: true, applicationId: true, seenAt: true },
    }),
    CORRECTION_NOT_FOUND_MESSAGE,
  );
  // An entry inside an application always names its position
  const responsible =
    entry.applicationId !== null &&
    (await db.position.count({
      where: { id: entry.positionId!, ownerId: actor.userId },
    })) > 0;
  if (!responsible) throw new UserError(NOT_RESPONSIBLE_MESSAGE);
  if (!entry.seenAt) {
    await db.adminCorrection.update({
      where: { id: correctionId },
      data: { seenAt: new Date() },
    });
  }
}
