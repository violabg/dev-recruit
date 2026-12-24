/**
 * This oracle owns Microsoft Entra directory provisioning and POC profile
 * switching, checked on the database rows and return values of
 * `ensureDirectoryUser`, `resolveInterviewerRefs` and `resolvePocUser`. It
 * owns `lib/services/directory-provisioning.ts` and `lib/services/poc-identity.ts`.
 *
 * ```ts
 * ensureDirectoryUser(db, oid, lookup)
 * // → { userId, created: true, banned: false } with actor "interviewer", role "user", emailVerified true
 * // → same userId, created: false, existing actor/role/banned untouched on repeat calls
 * // → UserError, nothing written when lookup fails, oid mismatches, or email belongs to an unlinked local user
 * resolveInterviewerRefs(db, ["local-1", "entra:" + oid], lookup)
 * // → deduplicated canonical local User.id[] in first-seen order; atomic UserError with nothing written on bad ref, missing/inactive, banned, or email-colliding employee
 * resolvePocUser(db, targetId, signedIn)
 * // → target user iff signedIn.actor === "admin" and target exists and is not banned; otherwise signedIn
 * ```
 *
 * Why must `ensureDirectoryUser` refuse an unlinked local email instead of
 * linking it? A recycled corporate mailbox can carry the same address as a
 * former administrator, so attaching a new Entra object id would hand over the
 * old account's privileges. Why must `resolvePocUser` check the signed-in
 * user's actor? With open company SSO, any employee who signs in could pick an
 * administrator from the cookie override unless switching is gated on a real
 * admin.
 *
 * Three records decide every outcome: the `Account(providerId, accountId)` row
 * keyed by the immutable lowercase Entra object id, the `User` row with its
 * normalized lowercase email and local `actor`/`role`/`banned`, and the
 * `signedIn` fallback passed to `resolvePocUser`.
 *
 * For every valid Entra `oid` of an active `Member` employee,
 * `ensureDirectoryUser` creates at most one `User` (`actor: "interviewer"`,
 * `role: "user"`, `emailVerified: true`) and one
 * `Account(providerId: "microsoft", accountId: oid)`, and repeated calls
 * return the same `userId` without overwriting `actor`, `role` or `banned`
 * (Decision by Paolo Bernardini (GitHub violabg), 2026-12-21). For every active
 * `Member` employee whose lowercase email already belongs to a `User` not
 * linked to that Microsoft `oid`, `ensureDirectoryUser` refuses with a
 * `UserError` and writes nothing. For every mix of local user IDs and
 * `entra:<oid>` references, `resolveInterviewerRefs` refuses any malformed
 * `entra:` reference, missing/inactive/guest Entra user, or locally banned
 * user, and otherwise returns deduplicated canonical local `User.id`s
 * preserving order. For every signed-in user and any `dr-poc-user` cookie
 * value, `resolvePocUser` returns another user if and only if the signed-in
 * user has `actor === "admin"` and the target exists and is not banned; for
 * every `owner` or `interviewer`, it always returns the signed-in user.
 *
 * The model predicts every return value, refusal and final table state from
 * the initial seed and request sequence alone. The driver runs the real
 * functions against `tests/mocks/memory-prisma.ts` with a pure in-memory
 * directory stub, injecting lookup-time, pre-transaction, intervening-commit,
 * and post-user-create unique-constraint races to cover concurrent provisioning.
 * Limits: HTTP calls to Microsoft Graph, OAuth token caching and Better Auth
 * route wiring live outside this oracle in `lib/services/microsoft-directory.ts`
 * and `lib/auth.ts`; `resolvePocUser` trusts that `fallback` was loaded fresh
 * from the database by the caller.
 */
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vitest";
import type { Database } from "@/lib/db";
import type { ActorType } from "@/lib/db-types";
import {
  ensureDirectoryUser,
  parseEntraRef,
  resolveInterviewerRefs,
  type DirectoryEmployee,
} from "@/lib/services/directory-provisioning";
import {
  POC_USER_FIELDS,
  resolvePocUser,
  type PocUser,
} from "@/lib/services/poc-identity";
import { UserError } from "@/lib/services/user-error";
import { databaseOver, delegatesOf } from "../../mocks/memory-db";
import { createMemoryPrisma } from "../../mocks/memory-prisma";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-21: Entra ID SSO and directory provisioning security laws approved in conversation";

const OID_A = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const OID_B = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e";
const OID_C = "c3d4e5f6-a7b8-4c9d-0e1f-2a3b4c5d6e7f";
const OID_MISSING = "d4e5f6a7-b8c9-4d0e-8f1a-2b3c4d5e6f7a";
const OID_MISMATCH = "e5f6a7b8-c9d0-4e1f-9a2b-3c4d5e6f7a8b";
const OID_COLLISION = "f6a7b8c9-d0e1-4f2a-ab3c-4d5e6f7a8b9c";

const SENTINEL_RAW_ERROR = new Error("db connection lost");
const SENTINEL_NO_CODE_ERROR = { code: "P2003" };

const DIRECTORY: Record<string, DirectoryEmployee> = {
  [OID_A]: {
    oid: OID_A.toUpperCase(),
    displayName: "Mario Rossi",
    firstName: "Mario",
    lastName: "Rossi",
    email: "Mario.Rossi@Spindox.IT",
    jobTitle: "Engineer",
    department: "Tech",
  },
  [OID_B]: {
    oid: OID_B,
    displayName: "Elena Bianchi",
    firstName: "Elena",
    lastName: "Bianchi",
    email: "elena.bianchi@spindox.it",
    jobTitle: "Architect",
    department: "Cloud",
  },
  [OID_C]: {
    oid: OID_C,
    displayName: "Luca Verdi",
    firstName: "Luca",
    lastName: "Verdi",
    email: "luca.verdi@spindox.it",
    jobTitle: null,
    department: null,
  },
  [OID_MISMATCH]: {
    oid: OID_B,
    displayName: "Wrong Oid",
    firstName: "Wrong",
    lastName: "Oid",
    email: "wrong.oid@spindox.it",
    jobTitle: null,
    department: null,
  },
  [OID_COLLISION]: {
    oid: OID_COLLISION,
    displayName: "Colliding Employee",
    firstName: "Colliding",
    lastName: "Employee",
    email: "legacy.local@spindox.it",
    jobTitle: "Analyst",
    department: "Ops",
  },
};

type CallOutcome =
  | { ok: true; userId: string; created: boolean; banned: boolean }
  | { ok: false; kind: "user-error" | "other"; message: string };

type ErrorOutcome = {
  ok: false;
  kind: "user-error" | "other";
  message: string;
};

type UserSnapshot = {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  actor: string;
  role: string;
  banned: boolean;
  emailVerified: boolean;
  jobTitle: string | null;
  department: string | null;
};

type AccountSnapshot = {
  providerId: string;
  accountId: string;
  userId: string;
};

function snapshotUsers(
  tables: Record<string, Record<string, unknown>[]>,
): UserSnapshot[] {
  return (tables.user ?? [])
    .map((row) => ({
      id: String(row.id),
      name: String(row.name),
      firstName: row.firstName == null ? null : String(row.firstName),
      lastName: row.lastName == null ? null : String(row.lastName),
      email: String(row.email),
      actor: String(row.actor),
      role: String(row.role),
      banned: row.banned === true,
      emailVerified: row.emailVerified === true,
      jobTitle: row.jobTitle == null ? null : String(row.jobTitle),
      department: row.department == null ? null : String(row.department),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function snapshotAccounts(
  tables: Record<string, Record<string, unknown>[]>,
): AccountSnapshot[] {
  return (tables.account ?? [])
    .map((row) => ({
      providerId: String(row.providerId),
      accountId: String(row.accountId),
      userId: String(row.userId),
    }))
    .sort((a, b) =>
      `${a.providerId}:${a.accountId}`.localeCompare(
        `${b.providerId}:${b.accountId}`,
      ),
    );
}

function toErrorOutcome(error: unknown): ErrorOutcome {
  if (error instanceof UserError) {
    return { ok: false, kind: "user-error", message: error.message };
  }
  return {
    ok: false,
    kind: "other",
    message: error instanceof Error ? error.message : String(error),
  };
}

function toOutcome(error: unknown): CallOutcome {
  return toErrorOutcome(error);
}

function formatOid(oid: string, variant: "plain" | "upper-spaced"): string {
  return variant === "upper-spaced" ? `  ${oid.toUpperCase()}  ` : oid;
}

function observationOf<T>(
  trace: ReadonlyArray<Observation>,
  checkpoint: string,
): T {
  const entry = trace.find((item) => item.checkpoint === checkpoint);
  return entry?.value as T;
}

function editCheckpoint(
  trace: ReadonlyArray<Observation>,
  checkpoint: string,
  edit: (value: Record<string, unknown>) => Record<string, unknown>,
): Observation[] {
  return trace.map((item) =>
    item.checkpoint === checkpoint
      ? { ...item, value: edit(item.value as Record<string, unknown>) }
      : item,
  );
}

type RaceMode =
  | "none"
  | "lookup-winner"
  | "pre-tx-winner"
  | "pre-tx-banned"
  | "pre-tx-winner-renamed"
  | "intervening-banned"
  | "intervening-commit"
  | "p2002-microsoft"
  | "post-user-create-p2002-microsoft"
  | "persistent-p2002"
  | "single-p2002-then-ok"
  | "p2002-then-raw-error"
  | "p2002-email"
  | "post-user-create-p2002-email"
  | "raw-error"
  | "null-error"
  | "string-error"
  | "no-code-error";

async function insertCompetingWinner(
  mem: ReturnType<typeof createMemoryPrisma>,
  employee: DirectoryEmployee,
  banned = false,
  email = employee.email,
) {
  const accountId = employee.oid.trim().toLowerCase();
  const alreadyLinked = (mem.tables.account ?? []).some(
    (acc) => acc.providerId === "microsoft" && acc.accountId === accountId,
  );
  if (alreadyLinked) return;

  const winner = delegatesOf(mem.db);
  const created = await winner.user.create({
    data: {
      name: employee.displayName,
      firstName: employee.firstName,
      lastName: employee.lastName,
      email: email.trim().toLowerCase(),
      emailVerified: true,
      actor: "owner",
      role: "user",
      banned,
      jobTitle: employee.jobTitle,
      department: employee.department,
    },
    select: { id: true },
  });
  await winner.account.create({
    data: {
      providerId: "microsoft",
      accountId,
      userId: created.id,
    },
  });
}

async function insertCompetingEmailOwner(
  mem: ReturnType<typeof createMemoryPrisma>,
  employee: DirectoryEmployee,
) {
  const winner = delegatesOf(mem.db);
  await winner.user.create({
    data: {
      name: "Other Local",
      email: employee.email.trim().toLowerCase(),
      emailVerified: true,
      actor: "admin",
      role: "admin",
      banned: false,
    },
  });
}

function wrapDbWithRace(
  mem: ReturnType<typeof createMemoryPrisma>,
  race: RaceMode,
  employee: DirectoryEmployee,
  options?: {
    counters?: {
      userCreateCalls: number;
      userFindCalls: number;
      transactionCalls: number;
      lastUserCreateSelect: Record<string, boolean> | null;
    };
    onInjected?: (snapshot: Record<string, Record<string, unknown>[]>) => void;
  },
): Database {
  let fired = false;
  let txAttempt = 0;
  const counters = options?.counters;
  const baseClient = mem.client as unknown as Record<string, unknown>;

  const wrapUserDelegate = (
    userDelegate: Record<string, unknown>,
    savedForTx: Record<string, Record<string, unknown>[]> | null,
    onCommitted?: (snapshot: Record<string, Record<string, unknown>[]>) => void,
  ) =>
    new Proxy(userDelegate, {
      get(target, prop) {
        if (prop === "create") {
          return async (...args: unknown[]) => {
            if (counters) {
              counters.userCreateCalls++;
              counters.lastUserCreateSelect =
                (args[0] as { select?: Record<string, boolean> } | undefined)
                  ?.select ?? null;
            }
            return (target.create as (...a: unknown[]) => Promise<unknown>)(
              ...args,
            );
          };
        }
        if (prop === "findUnique") {
          return async (...args: unknown[]) => {
            if (counters) counters.userFindCalls++;
            if (
              savedForTx &&
              (race === "intervening-commit" || race === "intervening-banned") &&
              !fired
            ) {
              fired = true;
              await insertCompetingWinner(
                mem,
                employee,
                race === "intervening-banned",
              );
              // The other transaction committed: a rollback of ours keeps it
              const committed = mem.snapshot();
              onCommitted?.(committed);
              options?.onInjected?.(committed);
            }
            return (target.findUnique as (...a: unknown[]) => Promise<unknown>)(
              ...args,
            );
          };
        }
        return target[prop as string];
      },
    });

  const wrapAccountDelegate = (
    accountDelegate: Record<string, unknown>,
    savedForTx: Record<string, Record<string, unknown>[]>,
    markSkipRollback: () => void,
  ) =>
    new Proxy(accountDelegate, {
      get(target, prop) {
        if (prop === "create") {
          return async (...args: unknown[]) => {
            if (
              !fired &&
              (race === "post-user-create-p2002-microsoft" ||
                race === "post-user-create-p2002-email")
            ) {
              fired = true;
              mem.load(savedForTx);
              if (race === "post-user-create-p2002-microsoft") {
                await insertCompetingWinner(mem, employee);
              } else {
                await insertCompetingEmailOwner(mem, employee);
              }
              options?.onInjected?.(mem.snapshot());
              markSkipRollback();
              throw Object.assign(new Error("unique violation"), {
                sqlState: "23505",
              });
            }
            return (target.create as (...a: unknown[]) => Promise<unknown>)(
              ...args,
            );
          };
        }
        return target[prop as string];
      },
    });

  return databaseOver(new Proxy(baseClient, {
    get(target, prop) {
      if (prop === "user") {
        return wrapUserDelegate(target.user as Record<string, unknown>, null);
      }
      if (prop === "$transaction") {
        return async (callback: (tx: unknown) => Promise<unknown>) => {
          txAttempt++;
          if (counters) counters.transactionCalls++;
          const saved = mem.snapshot();
          let rollbackTarget = saved;
          let skipRollback = false;
          try {
            if (race === "raw-error") {
              throw SENTINEL_RAW_ERROR;
            }
            if (race === "null-error") {
              throw null;
            }
            if (race === "string-error") {
              throw "plain-string-error";
            }
            if (race === "no-code-error") {
              throw SENTINEL_NO_CODE_ERROR;
            }
            if (race === "persistent-p2002") {
              throw Object.assign(new Error("unique violation"), {
                sqlState: "23505",
              });
            }
            if (race === "p2002-then-raw-error") {
              if (txAttempt === 1) {
                throw Object.assign(new Error("unique violation"), {
                  sqlState: "23505",
                });
              }
              throw SENTINEL_RAW_ERROR;
            }
            if (race === "single-p2002-then-ok" && txAttempt === 1) {
              await insertCompetingWinner(mem, employee);
              options?.onInjected?.(mem.snapshot());
              skipRollback = true;
              throw Object.assign(new Error("unique violation"), {
                sqlState: "23505",
              });
            }
            if (
              !fired &&
              (race === "pre-tx-winner" ||
                race === "pre-tx-banned" ||
                race === "pre-tx-winner-renamed")
            ) {
              fired = true;
              await insertCompetingWinner(
                mem,
                employee,
                race === "pre-tx-banned",
                race === "pre-tx-winner-renamed"
                  ? "previous.address@spindox.it"
                  : undefined,
              );
              rollbackTarget = mem.snapshot();
              options?.onInjected?.(rollbackTarget);
            }
            if (
              !fired &&
              (race === "p2002-microsoft" || race === "p2002-email")
            ) {
              fired = true;
              if (race === "p2002-microsoft") {
                await insertCompetingWinner(mem, employee);
              } else {
                await insertCompetingEmailOwner(mem, employee);
              }
              options?.onInjected?.(mem.snapshot());
              skipRollback = true;
              throw Object.assign(new Error("unique violation"), {
                sqlState: "23505",
              });
            }
            const wrappedTx = new Proxy(target, {
              get(txTarget, txProp) {
                if (txProp === "user") {
                  return wrapUserDelegate(
                    txTarget.user as Record<string, unknown>,
                    rollbackTarget,
                    (snapshot) => {
                      rollbackTarget = snapshot;
                    },
                  );
                }
                if (txProp === "account") {
                  return wrapAccountDelegate(
                    txTarget.account as Record<string, unknown>,
                    rollbackTarget,
                    () => {
                      skipRollback = true;
                    },
                  );
                }
                return txTarget[txProp as string];
              },
            });
            return await callback(wrappedTx);
          } catch (error) {
            if (!skipRollback) {
              mem.load(rollbackTarget);
            }
            throw error;
          }
        };
      }
      return target[prop as string];
    },
  }));
}

// ---------------------------------------------------------------- Law 1

type OidHistory = {
  seedMode:
    | "empty"
    | "prelinked-owner"
    | "prelinked-admin-banned"
    | "other-provider-same-oid";
  oidKey: "a" | "b" | "invalid" | "missing" | "mismatch";
  format: "plain" | "upper-spaced";
  calls: 1 | 2;
  linkedInactive: boolean;
  race:
    | "none"
    | "lookup-winner"
    | "pre-tx-winner"
    | "intervening-commit"
    | "p2002-microsoft"
    | "post-user-create-p2002-microsoft"
    | "raw-error"
    | "null-error"
    | "string-error"
    | "no-code-error";
};

type OidExpected = {
  states: string[];
  outcomeKind: "ok" | "user-error" | "other";
  expectedActor: string | null;
  expectedRole: string | null;
  expectedBanned: boolean | null;
  expectedCreatedFirst: boolean;
  expectedUsers: number;
  expectedAccounts: number;
  expectedAccountId: string | null;
  expectedEmail: string | null;
  expectedName: string | null;
  expectedFirstName: string | null;
  expectedLastName: string | null;
  expectedJobTitle: string | null;
  expectedDepartment: string | null;
  expectedLookupCalls: number;
  expectedTransactionCalls: number;
  expectedUserFindCalls: number;
  expectedUserCreateSelect: Record<string, boolean> | null;
  expectExactThrown: boolean;
};

type OidObserved = {
  outcomes: CallOutcome[];
  userCount: number;
  accountCount: number;
  matchedAccountId: string | null;
  matchedAccountUserId: string | null;
  matchedUser: {
    name: string;
    firstName: string | null;
    lastName: string | null;
    actor: string;
    role: string;
    banned: boolean;
    emailVerified: boolean;
    email: string;
    jobTitle: string | null;
    department: string | null;
  } | null;
  everyOutcomeMatchesAccountUserId: boolean;
  secondCallCreated: boolean;
  lookupCalls: number;
  transactionCalls: number;
  userFindCalls: number;
  lastUserCreateSelect: Record<string, boolean> | null;
  exactThrown: boolean;
  wholeRead: boolean;
};

const oidKeyToValue = (key: OidHistory["oidKey"]) =>
  key === "a"
    ? OID_A
    : key === "b"
      ? OID_B
      : key === "missing"
        ? OID_MISSING
        : key === "mismatch"
          ? OID_MISMATCH
          : "not-a-guid";

const oidHistoryArb: fc.Arbitrary<OidHistory> = fc.record({
  seedMode: fc.constantFrom(
    "empty",
    "prelinked-owner",
    "prelinked-admin-banned",
    "other-provider-same-oid",
  ),
  oidKey: fc.constantFrom("a", "b", "invalid", "missing", "mismatch"),
  format: fc.constantFrom("plain", "upper-spaced"),
  calls: fc.constantFrom(1, 2),
  linkedInactive: fc.boolean(),
  race: fc.constantFrom(
    "none",
    "lookup-winner",
    "pre-tx-winner",
    "intervening-commit",
    "p2002-microsoft",
    "post-user-create-p2002-microsoft",
    "raw-error",
    "null-error",
    "string-error",
    "no-code-error",
  ),
});

function oidModel(h: OidHistory): OidExpected {
  const baseUsers = h.seedMode === "empty" ? 0 : 1;
  const baseAccounts = h.seedMode === "empty" ? 0 : 1;
  const rawOid = oidKeyToValue(h.oidKey);
  const employee = DIRECTORY[rawOid];
  const prelinked =
    h.oidKey === "a" &&
    (h.seedMode === "prelinked-owner" ||
      h.seedMode === "prelinked-admin-banned");
  const isOtherError =
    h.race === "raw-error" ||
    h.race === "null-error" ||
    h.race === "string-error" ||
    h.race === "no-code-error";

  if (h.oidKey === "invalid") {
    return {
      states: ["invalid-oid"],
      outcomeKind: "user-error",
      expectedActor: null,
      expectedRole: null,
      expectedBanned: null,
      expectedCreatedFirst: false,
      expectedUsers: baseUsers,
      expectedAccounts: baseAccounts,
      expectedAccountId: null,
      expectedEmail: null,
      expectedName: null,
      expectedFirstName: null,
      expectedLastName: null,
      expectedJobTitle: null,
      expectedDepartment: null,
      expectedLookupCalls: 0,
      expectedTransactionCalls: 0,
      expectedUserFindCalls: 0,
      expectedUserCreateSelect: null,
      expectExactThrown: false,
    };
  }
  if (h.oidKey === "missing" || h.linkedInactive) {
    return {
      states: [
        prelinked && h.linkedInactive ? "linked-inactive" : "missing-employee",
      ],
      outcomeKind: "user-error",
      expectedActor: null,
      expectedRole: null,
      expectedBanned: null,
      expectedCreatedFirst: false,
      expectedUsers: baseUsers,
      expectedAccounts: baseAccounts,
      expectedAccountId: null,
      expectedEmail: null,
      expectedName: null,
      expectedFirstName: null,
      expectedLastName: null,
      expectedJobTitle: null,
      expectedDepartment: null,
      expectedLookupCalls: h.calls,
      expectedTransactionCalls: 0,
      expectedUserFindCalls: 0,
      expectedUserCreateSelect: null,
      expectExactThrown: false,
    };
  }
  if (h.oidKey === "mismatch") {
    return {
      states: ["oid-mismatch"],
      outcomeKind: "user-error",
      expectedActor: null,
      expectedRole: null,
      expectedBanned: null,
      expectedCreatedFirst: false,
      expectedUsers: baseUsers,
      expectedAccounts: baseAccounts,
      expectedAccountId: null,
      expectedEmail: null,
      expectedName: null,
      expectedFirstName: null,
      expectedLastName: null,
      expectedJobTitle: null,
      expectedDepartment: null,
      expectedLookupCalls: h.calls,
      expectedTransactionCalls: 0,
      expectedUserFindCalls: 0,
      expectedUserCreateSelect: null,
      expectExactThrown: false,
    };
  }
  if (prelinked) {
    return {
      states: ["prelinked-preserved"],
      outcomeKind: "ok",
      expectedActor: h.seedMode === "prelinked-owner" ? "owner" : "admin",
      expectedRole: h.seedMode === "prelinked-owner" ? "user" : "admin",
      expectedBanned: h.seedMode === "prelinked-admin-banned",
      expectedCreatedFirst: false,
      expectedUsers: 1,
      expectedAccounts: 1,
      expectedAccountId: OID_A,
      expectedEmail: "mario.rossi@spindox.it",
      expectedName:
        h.seedMode === "prelinked-owner"
          ? "Prelinked Owner"
          : "Prelinked Admin",
      expectedFirstName: null,
      expectedLastName: null,
      expectedJobTitle: null,
      expectedDepartment: null,
      expectedLookupCalls: h.calls,
      expectedTransactionCalls: 0,
      expectedUserFindCalls: 0,
      expectedUserCreateSelect: null,
      expectExactThrown: false,
    };
  }
  if (isOtherError) {
    return {
      states: [h.race],
      outcomeKind: "other",
      expectedActor: null,
      expectedRole: null,
      expectedBanned: null,
      expectedCreatedFirst: false,
      expectedUsers: baseUsers,
      expectedAccounts: baseAccounts,
      expectedAccountId: null,
      expectedEmail: null,
      expectedName: null,
      expectedFirstName: null,
      expectedLastName: null,
      expectedJobTitle: null,
      expectedDepartment: null,
      expectedLookupCalls: h.calls,
      expectedTransactionCalls: h.calls,
      expectedUserFindCalls: 0,
      expectedUserCreateSelect: null,
      expectExactThrown: true,
    };
  }
  if (
    h.race === "lookup-winner" ||
    h.race === "pre-tx-winner" ||
    h.race === "intervening-commit" ||
    h.race === "p2002-microsoft" ||
    h.race === "post-user-create-p2002-microsoft"
  ) {
    const raceState =
      h.race === "lookup-winner"
        ? "lookup-race"
        : h.race === "pre-tx-winner"
          ? "pre-tx-winner"
          : h.race === "intervening-commit"
            ? "intervening-commit"
            : h.race === "p2002-microsoft"
              ? "p2002-race"
              : "post-user-create-p2002-race";
    return {
      states: [raceState],
      outcomeKind: "ok",
      expectedActor: "owner",
      expectedRole: "user",
      expectedBanned: false,
      expectedCreatedFirst: false,
      expectedUsers: baseUsers + 1,
      expectedAccounts: baseAccounts + 1,
      expectedAccountId: rawOid.toLowerCase(),
      expectedEmail: employee!.email.trim().toLowerCase(),
      expectedName: employee!.displayName,
      expectedFirstName: employee!.firstName,
      expectedLastName: employee!.lastName,
      expectedJobTitle: employee!.jobTitle,
      expectedDepartment: employee!.department,
      expectedLookupCalls: h.calls,
      expectedTransactionCalls: h.race === "lookup-winner" ? 0 : 1,
      expectedUserFindCalls:
        h.race === "intervening-commit" ||
        h.race === "post-user-create-p2002-microsoft"
          ? 1
          : 0,
      expectedUserCreateSelect:
        h.race === "post-user-create-p2002-microsoft" ? { id: true } : null,
      expectExactThrown: false,
    };
  }
  const state =
    h.seedMode === "other-provider-same-oid" && h.oidKey === "a"
      ? "other-provider-ignored"
      : h.calls === 2
        ? "repeat-call"
        : "fresh-create";
  return {
    states: [state],
    outcomeKind: "ok",
    expectedActor: "interviewer",
    expectedRole: "user",
    expectedBanned: false,
    expectedCreatedFirst: true,
    expectedUsers: baseUsers + 1,
    expectedAccounts: baseAccounts + 1,
    expectedAccountId: rawOid.toLowerCase(),
    expectedEmail: employee!.email.trim().toLowerCase(),
    expectedName: employee!.displayName,
    expectedFirstName: employee!.firstName,
    expectedLastName: employee!.lastName,
    expectedJobTitle: employee!.jobTitle,
    expectedDepartment: employee!.department,
    expectedLookupCalls: h.calls,
    expectedTransactionCalls: 1,
    expectedUserFindCalls: 1,
    expectedUserCreateSelect: { id: true },
    expectExactThrown: false,
  };
}

const LAW_OID = "oid-binding";
const LAW_TAKEOVER = "no-email-takeover";
const LAW_REFS = "interviewer-refs";
const LAW_POC = "poc-admin-only";

describe("entra identity oracle", () => {
  oracleProperty({
    id: "entra-identity/oid-binding",
    owns: ["lib/services/directory-provisioning.ts#ensureDirectoryUser"],
    law: {
      statement:
        "For every valid Entra oid of an active Member employee, ensureDirectoryUser creates at most one User (actor 'interviewer', role 'user', emailVerified true) and one Account(providerId 'microsoft', accountId oid), and repeated calls return the same userId without overwriting actor, role or banned.",
      authority: AUTHORITY,
      limits:
        "Uses an in-memory EmployeeLookup stub and tests/mocks/memory-prisma.ts; concurrent races are modeled deterministically via lookup-time, pre-transaction, intervening-commit, and forced unique-key (23505) before or after user creation.",
    },
    histories: {
      arbitrary: oidHistoryArb,
      runs: 80,
      fixedSeeds: [20261221],
      states: [
        "fresh-create",
        "repeat-call",
        "prelinked-preserved",
        "other-provider-ignored",
        "invalid-oid",
        "missing-employee",
        "linked-inactive",
        "oid-mismatch",
        "lookup-race",
        "pre-tx-winner",
        "intervening-commit",
        "p2002-race",
        "post-user-create-p2002-race",
        "raw-error",
        "null-error",
        "string-error",
        "no-code-error",
      ],
      constructed: [
        {
          name: "fresh-create",
          enters: ["fresh-create"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "upper-spaced",
            calls: 1,
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "repeat-call",
          enters: ["repeat-call"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "b",
            format: "upper-spaced",
            calls: 2,
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "prelinked-preserved",
          enters: ["prelinked-preserved"],
          build: (): OidHistory => ({
            seedMode: "prelinked-admin-banned",
            oidKey: "a",
            format: "upper-spaced",
            calls: 2,
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "other-provider-ignored",
          enters: ["other-provider-ignored"],
          build: (): OidHistory => ({
            seedMode: "other-provider-same-oid",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "invalid-oid",
          enters: ["invalid-oid"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "invalid",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "missing-employee",
          enters: ["missing-employee"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "missing",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "linked-inactive",
          enters: ["linked-inactive"],
          build: (): OidHistory => ({
            seedMode: "prelinked-owner",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: true,
            race: "none",
          }),
        },
        {
          name: "oid-mismatch",
          enters: ["oid-mismatch"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "mismatch",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "lookup-race",
          enters: ["lookup-race"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "lookup-winner",
          }),
        },
        {
          name: "pre-tx-winner",
          enters: ["pre-tx-winner"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "pre-tx-winner",
          }),
        },
        {
          name: "intervening-commit",
          enters: ["intervening-commit"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "intervening-commit",
          }),
        },
        {
          name: "p2002-race",
          enters: ["p2002-race"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "p2002-microsoft",
          }),
        },
        {
          name: "post-user-create-p2002-race",
          enters: ["post-user-create-p2002-race"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "post-user-create-p2002-microsoft",
          }),
        },
        {
          name: "raw-error",
          enters: ["raw-error"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 2,
            linkedInactive: false,
            race: "raw-error",
          }),
        },
        {
          name: "null-error",
          enters: ["null-error"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "null-error",
          }),
        },
        {
          name: "string-error",
          enters: ["string-error"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "string-error",
          }),
        },
        {
          name: "no-code-error",
          enters: ["no-code-error"],
          build: (): OidHistory => ({
            seedMode: "empty",
            oidKey: "a",
            format: "plain",
            calls: 1,
            linkedInactive: false,
            race: "no-code-error",
          }),
        },
      ],
    },
    model: oidModel,
    reached: (_h, _trace, expected) => expected.states,
    driver: async (h, observe) => {
      const mem = createMemoryPrisma();
      const seedUser =
        h.seedMode === "prelinked-owner"
          ? {
              id: "user-1",
              name: "Prelinked Owner",
              firstName: null,
              lastName: null,
              email: "mario.rossi@spindox.it",
              actor: "owner",
              role: "user",
              banned: false,
              emailVerified: true,
              jobTitle: null,
              department: null,
            }
          : h.seedMode === "prelinked-admin-banned"
            ? {
                id: "user-1",
                name: "Prelinked Admin",
                firstName: null,
                lastName: null,
                email: "mario.rossi@spindox.it",
                actor: "admin",
                role: "admin",
                banned: true,
                emailVerified: true,
                jobTitle: null,
                department: null,
              }
            : h.seedMode === "other-provider-same-oid"
              ? {
                  id: "user-1",
                  name: "GitHub User",
                  firstName: null,
                  lastName: null,
                  email: "github.user@example.com",
                  actor: "owner",
                  role: "user",
                  banned: false,
                  emailVerified: true,
                  jobTitle: null,
                  department: null,
                }
              : null;

      mem.load({
        user: seedUser ? [seedUser] : [],
        account: seedUser
          ? [
              {
                id: "account-1",
                providerId:
                  h.seedMode === "other-provider-same-oid"
                    ? "github"
                    : "microsoft",
                accountId: OID_A,
                userId: "user-1",
              },
            ]
          : [],
      });
      mem.clearReads();

      const rawOid = oidKeyToValue(h.oidKey);
      const targetEmployee = DIRECTORY[rawOid];
      const formatted = formatOid(rawOid, h.format);

      let lookupCalls = 0;
      let lookupRaceDone = false;
      const counters = {
        userCreateCalls: 0,
        userFindCalls: 0,
        transactionCalls: 0,
        lastUserCreateSelect: null as Record<string, boolean> | null,
      };
      const lookup = async (oid: string): Promise<DirectoryEmployee | null> => {
        lookupCalls++;
        if (h.linkedInactive) return null;
        const found = DIRECTORY[oid] ?? null;
        if (
          found &&
          found.oid.trim().toLowerCase() === oid &&
          h.race === "lookup-winner" &&
          !lookupRaceDone
        ) {
          lookupRaceDone = true;
          await insertCompetingWinner(mem, found);
        }
        return found;
      };

      const dummyEmployee = targetEmployee ?? DIRECTORY[OID_A]!;
      const db = wrapDbWithRace(
        mem,
        targetEmployee && h.race !== "lookup-winner" ? h.race : "none",
        dummyEmployee,
        { counters },
      );

      const expectedThrown =
        h.race === "raw-error"
          ? SENTINEL_RAW_ERROR
          : h.race === "null-error"
            ? null
            : h.race === "string-error"
              ? "plain-string-error"
              : h.race === "no-code-error"
                ? SENTINEL_NO_CODE_ERROR
                : undefined;

      const outcomes: CallOutcome[] = [];
      let exactThrown = false;
      for (let i = 0; i < h.calls; i++) {
        try {
          const result = await ensureDirectoryUser(db, formatted, lookup);
          outcomes.push({ ok: true, ...result });
        } catch (error) {
          if (i === 0 && error === expectedThrown) {
            exactThrown = true;
          }
          outcomes.push(toOutcome(error));
        }
      }

      const users = snapshotUsers(mem.tables);
      const accounts = snapshotAccounts(mem.tables);
      const matchedAccount = accounts.find(
        (acc) =>
          acc.providerId === "microsoft" &&
          acc.accountId === rawOid.toLowerCase(),
      );
      const matchedUser = matchedAccount
        ? (users.find((u) => u.id === matchedAccount.userId) ?? null)
        : null;

      observe("result", {
        outcomes,
        userCount: users.length,
        accountCount: accounts.length,
        matchedAccountId: matchedAccount?.accountId ?? null,
        matchedAccountUserId: matchedAccount?.userId ?? null,
        matchedUser: matchedUser
          ? {
              name: matchedUser.name,
              firstName: matchedUser.firstName,
              lastName: matchedUser.lastName,
              actor: matchedUser.actor,
              role: matchedUser.role,
              banned: matchedUser.banned,
              emailVerified: matchedUser.emailVerified,
              email: matchedUser.email,
              jobTitle: matchedUser.jobTitle,
              department: matchedUser.department,
            }
          : null,
        everyOutcomeMatchesAccountUserId:
          matchedAccount !== undefined &&
          outcomes.every(
            (outcome) => outcome.ok && outcome.userId === matchedAccount.userId,
          ),
        secondCallCreated: outcomes[1]?.ok ? outcomes[1].created : false,
        lookupCalls,
        transactionCalls: counters.transactionCalls,
        userFindCalls: counters.userFindCalls,
        lastUserCreateSelect: counters.lastUserCreateSelect,
        exactThrown,
        wholeRead: mem
          .reads()
          .some((entry) => entry.read.includes("directory-provisioning") && entry.whole),
      } satisfies OidObserved);
    },
    check: (_h, trace, expected): Verdict => {
      const actual = observationOf<OidObserved>(trace, "result");
      const first = actual.outcomes[0]!;
      const readCheck = differs("wholeRead", LAW_OID, actual.wholeRead, false);
      if (readCheck) return readCheck;
      const lookupCheck = differs(
        "lookupCalls",
        LAW_OID,
        actual.lookupCalls,
        expected.expectedLookupCalls,
      );
      if (lookupCheck) return lookupCheck;
      const txCheck =
        differs(
          "transactionCalls",
          LAW_OID,
          actual.transactionCalls,
          expected.expectedTransactionCalls,
        ) ??
        differs(
          "userFindCalls",
          LAW_OID,
          actual.userFindCalls,
          expected.expectedUserFindCalls,
        ) ??
        differs(
          "lastUserCreateSelect",
          LAW_OID,
          actual.lastUserCreateSelect,
          expected.expectedUserCreateSelect,
        );
      if (txCheck) return txCheck;

      if (expected.outcomeKind === "ok") {
        if (!first.ok) {
          return violation(
            "result",
            `expected ok, got ${first.kind}: ${first.message}`,
            LAW_OID,
          );
        }
        return (
          differs("first.created", LAW_OID, first.created, expected.expectedCreatedFirst) ??
          differs("first.banned", LAW_OID, first.banned, expected.expectedBanned) ??
          differs("userCount", LAW_OID, actual.userCount, expected.expectedUsers) ??
          differs("accountCount", LAW_OID, actual.accountCount, expected.expectedAccounts) ??
          differs("matchedAccountId", LAW_OID, actual.matchedAccountId, expected.expectedAccountId) ??
          differs("user.actor", LAW_OID, actual.matchedUser?.actor, expected.expectedActor) ??
          differs("user.role", LAW_OID, actual.matchedUser?.role, expected.expectedRole) ??
          differs("user.banned", LAW_OID, actual.matchedUser?.banned, expected.expectedBanned) ??
          differs("user.emailVerified", LAW_OID, actual.matchedUser?.emailVerified, true) ??
          differs("user.email", LAW_OID, actual.matchedUser?.email, expected.expectedEmail) ??
          differs("user.name", LAW_OID, actual.matchedUser?.name, expected.expectedName) ??
          differs("user.firstName", LAW_OID, actual.matchedUser?.firstName, expected.expectedFirstName) ??
          differs("user.lastName", LAW_OID, actual.matchedUser?.lastName, expected.expectedLastName) ??
          differs("user.jobTitle", LAW_OID, actual.matchedUser?.jobTitle, expected.expectedJobTitle) ??
          differs("user.department", LAW_OID, actual.matchedUser?.department, expected.expectedDepartment) ??
          differs("everyOutcomeMatchesAccountUserId", LAW_OID, actual.everyOutcomeMatchesAccountUserId, true) ??
          differs("secondCallCreated", LAW_OID, actual.secondCallCreated, false) ??
          pass
        );
      }

      if (first.ok) {
        return violation("result", "expected refusal, got ok", LAW_OID);
      }
      return (
        differs("outcomeKind", LAW_OID, first.kind, expected.outcomeKind) ??
        differs("exactThrown", LAW_OID, actual.exactThrown, expected.expectExactThrown) ??
        differs("userCount", LAW_OID, actual.userCount, expected.expectedUsers) ??
        differs("accountCount", LAW_OID, actual.accountCount, expected.expectedAccounts) ??
        pass
      );
    },
    calibrations: [
      {
        name: "rejects-double-create-on-repeat",
        law: LAW_OID,
        history: { constructed: "repeat-call" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            secondCallCreated: true,
          })),
      },
      {
        name: "rejects-mismatched-returned-user-id",
        law: LAW_OID,
        history: { constructed: "fresh-create" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            everyOutcomeMatchesAccountUserId: false,
          })),
      },
    ],
  });

  // ---------------------------------------------------------------- Law 2

  type TakeoverHistory = {
    existingActor: ActorType;
    existingBanned: boolean;
    mode: "direct" | "p2002-email" | "post-user-create-p2002-email";
  };

  type TakeoverObserved = {
    outcome: CallOutcome;
    accountsCount: number;
    sameTables: boolean;
    userCreateCalls: number;
    wholeRead: boolean;
  };

  const takeoverArb: fc.Arbitrary<TakeoverHistory> = fc.record({
    existingActor: fc.constantFrom("interviewer", "owner", "admin"),
    existingBanned: fc.boolean(),
    mode: fc.constantFrom("direct", "p2002-email", "post-user-create-p2002-email"),
  });

  oracleProperty({
    id: "entra-identity/no-email-takeover",
    owns: ["lib/services/directory-provisioning.ts#ensureDirectoryUser"],
    law: {
      statement:
        "For every active Member employee whose lowercase email already belongs to a User not linked to that Microsoft oid, ensureDirectoryUser refuses with a UserError and writes nothing.",
      authority: AUTHORITY,
      limits:
        "Covers direct email collision, unique-key (23505) email collision before user creation, and unique-key (23505) email collision after user creation rolling back the losing transaction.",
    },
    histories: {
      arbitrary: takeoverArb,
      runs: 40,
      fixedSeeds: [20261221],
      states: [
        "direct-collision",
        "p2002-email-collision",
        "post-user-create-p2002-email-collision",
      ],
      constructed: [
        {
          name: "direct-collision",
          enters: ["direct-collision"],
          build: (): TakeoverHistory => ({
            existingActor: "admin",
            existingBanned: false,
            mode: "direct",
          }),
        },
        {
          name: "p2002-email-collision",
          enters: ["p2002-email-collision"],
          build: (): TakeoverHistory => ({
            existingActor: "owner",
            existingBanned: false,
            mode: "p2002-email",
          }),
        },
        {
          name: "post-user-create-p2002-email-collision",
          enters: ["post-user-create-p2002-email-collision"],
          build: (): TakeoverHistory => ({
            existingActor: "owner",
            existingBanned: false,
            mode: "post-user-create-p2002-email",
          }),
        },
      ],
    },
    model: (h) => ({
      kind: "user-error" as const,
      expectedUserCreateCalls: h.mode === "post-user-create-p2002-email" ? 1 : 0,
      states: [
        h.mode === "direct"
          ? "direct-collision"
          : h.mode === "p2002-email"
            ? "p2002-email-collision"
            : "post-user-create-p2002-email-collision",
      ],
    }),
    reached: (_h, _trace, expected) => expected.states,
    driver: async (h, observe) => {
      const mem = createMemoryPrisma();
      const employee = DIRECTORY[OID_A]!;
      const email = employee.email.trim().toLowerCase();
      const counters = {
        userCreateCalls: 0,
        userFindCalls: 0,
        transactionCalls: 0,
        lastUserCreateSelect: null as Record<string, boolean> | null,
      };

      if (h.mode !== "direct") {
        mem.load({ user: [], account: [] });
        mem.clearReads();
        let baselineAfterInject: Record<string, Record<string, unknown>[]> | null =
          null;
        const db = wrapDbWithRace(mem, h.mode, employee, {
          counters,
          onInjected: (snap) => {
            baselineAfterInject = snap;
          },
        });
        let outcome: CallOutcome;
        try {
          outcome = {
            ok: true,
            ...(await ensureDirectoryUser(
              db,
              OID_A,
              async (oid) => DIRECTORY[oid] ?? null,
            )),
          };
        } catch (error) {
          outcome = toOutcome(error);
        }
        const after = mem.snapshot();
        const baseline = baselineAfterInject ?? after;
        observe("result", {
          outcome,
          accountsCount: snapshotAccounts(after).length,
          sameTables:
            baselineAfterInject !== null &&
            JSON.stringify(snapshotUsers(baseline)) ===
              JSON.stringify(snapshotUsers(after)) &&
            JSON.stringify(snapshotAccounts(baseline)) ===
              JSON.stringify(snapshotAccounts(after)),
          userCreateCalls: counters.userCreateCalls,
          wholeRead: mem
            .reads()
            .some(
              (entry) =>
                entry.read.includes("directory-provisioning") && entry.whole,
            ),
        } satisfies TakeoverObserved);
        return;
      }

      mem.load({
        user: [
          {
            id: "user-1",
            name: "Existing Admin",
            email,
            actor: h.existingActor,
            role: h.existingActor === "admin" ? "admin" : "user",
            banned: h.existingBanned,
            emailVerified: true,
          },
        ],
        account: [],
      });
      mem.clearReads();
      const db = wrapDbWithRace(mem, "none", employee, { counters });
      const before = mem.snapshot();
      let outcome: CallOutcome;
      try {
        outcome = {
          ok: true,
          ...(await ensureDirectoryUser(
            db,
            OID_A,
            async (oid) => DIRECTORY[oid] ?? null,
          )),
        };
      } catch (error) {
        outcome = toOutcome(error);
      }
      const after = mem.snapshot();
      observe("result", {
        outcome,
        accountsCount: snapshotAccounts(after).length,
        sameTables:
          JSON.stringify(snapshotUsers(before)) ===
            JSON.stringify(snapshotUsers(after)) &&
          JSON.stringify(snapshotAccounts(before)) ===
            JSON.stringify(snapshotAccounts(after)),
        userCreateCalls: counters.userCreateCalls,
        wholeRead: mem
          .reads()
          .some(
            (entry) =>
              entry.read.includes("directory-provisioning") && entry.whole,
          ),
      } satisfies TakeoverObserved);
    },
    check: (_h, trace, expected): Verdict => {
      const actual = observationOf<TakeoverObserved>(trace, "result");
      if (actual.outcome.ok) {
        return violation("result", "expected UserError, got ok", LAW_TAKEOVER);
      }
      return (
        differs("outcome.kind", LAW_TAKEOVER, actual.outcome.kind, expected.kind) ??
        differs("accountsCount", LAW_TAKEOVER, actual.accountsCount, 0) ??
        differs("sameTables", LAW_TAKEOVER, actual.sameTables, true) ??
        differs(
          "userCreateCalls",
          LAW_TAKEOVER,
          actual.userCreateCalls,
          expected.expectedUserCreateCalls,
        ) ??
        differs("wholeRead", LAW_TAKEOVER, actual.wholeRead, false) ??
        pass
      );
    },
    calibrations: [
      {
        name: "rejects-silent-email-link",
        law: LAW_TAKEOVER,
        history: { constructed: "direct-collision" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            accountsCount: 1,
          })),
      },
      {
        name: "rejects-leaked-user-row-after-p2002",
        law: LAW_TAKEOVER,
        history: { constructed: "post-user-create-p2002-email-collision" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            sameTables: false,
          })),
      },
    ],
  });

  // ---------------------------------------------------------------- Law 3

  type RefToken =
    | "local-1"
    | "local-linked"
    | "entra-a"
    | "entra-a-upper"
    | "entra-b"
    | "entra-linked"
    | "entra-banned"
    | "entra-malformed"
    | "entra-missing"
    | "entra-linked-inactive"
    | "entra-email-collision";

  type RefsRace =
    | "none"
    | "pre-tx-winner"
    | "pre-tx-banned"
    | "pre-tx-winner-renamed"
    | "intervening-banned"
    | "persistent-p2002"
    | "single-p2002-then-ok"
    | "p2002-then-raw-error"
    | "raw-error";

  type RefsHistory = {
    refs: RefToken[];
    linkedInactive: boolean;
    race: RefsRace;
  };

  type RefsObserved =
    | {
        ok: true;
        ids: string[];
        provisionedAny: boolean;
        lookupCalls: number;
        transactionCalls: number;
        nonEntraParsedNull: boolean;
      }
    | {
        ok: false;
        kind: string;
        message: string;
        exactThrown: boolean;
        sameTables: boolean;
        lookupCalls: number;
        transactionCalls: number;
        nonEntraParsedNull: boolean;
      };

  const refValue = (token: RefToken): string => {
    switch (token) {
      case "local-1":
        return "user-1";
      case "local-linked":
        return "user-2";
      case "entra-a":
        return `entra:${OID_A}`;
      case "entra-a-upper":
        return `entra:${OID_A.toUpperCase()}`;
      case "entra-b":
        return `entra:${OID_B}`;
      case "entra-linked":
      case "entra-linked-inactive":
        return `entra:${OID_B}`;
      case "entra-banned":
        return `entra:${OID_C}`;
      case "entra-malformed":
        return "entra:bad-guid";
      case "entra-missing":
        return `entra:${OID_MISSING}`;
      case "entra-email-collision":
        return `entra:${OID_COLLISION}`;
    }
  };

  const refsArb: fc.Arbitrary<RefsHistory> = fc.record({
    refs: fc.array(
      fc.constantFrom<RefToken>(
        "local-1",
        "local-linked",
        "entra-a",
        "entra-a-upper",
        "entra-b",
        "entra-linked",
        "entra-banned",
        "entra-malformed",
        "entra-missing",
        "entra-linked-inactive",
        "entra-email-collision",
      ),
      { minLength: 0, maxLength: 5 },
    ),
    linkedInactive: fc.boolean(),
    race: fc.constantFrom<RefsRace>(
      "none",
      "pre-tx-winner",
      "pre-tx-banned",
      "pre-tx-winner-renamed",
      "intervening-banned",
      "persistent-p2002",
      "single-p2002-then-ok",
      "p2002-then-raw-error",
      "raw-error",
    ),
  });

  function oidOfRefToken(token: RefToken): string | null {
    switch (token) {
      case "entra-a":
      case "entra-a-upper":
        return OID_A;
      case "entra-b":
      case "entra-linked":
      case "entra-linked-inactive":
        return OID_B;
      case "entra-banned":
        return OID_C;
      case "entra-missing":
        return OID_MISSING;
      case "entra-email-collision":
        return OID_COLLISION;
      default:
        return null;
    }
  }

  oracleProperty({
    id: "entra-identity/interviewer-refs",
    owns: ["lib/services/directory-provisioning.ts#resolveInterviewerRefs"],
    law: {
      statement:
        "For every mix of local user IDs and entra:<oid> references, resolveInterviewerRefs refuses any malformed entra: reference, missing/inactive/guest Entra user, or locally banned user, and otherwise returns deduplicated canonical local User.ids preserving order.",
      authority: AUTHORITY,
      limits:
        "Local IDs are passed through without querying the users table (the downstream domain services check local existence and ban status). Phase 1 validates all Entra references before Phase 2 provisions all missing users atomically in a single transaction.",
    },
    histories: {
      arbitrary: refsArb,
      runs: 100,
      fixedSeeds: [20261221],
      states: [
        "dedup-local-and-entra",
        "dedup-mixed-case-oid",
        "new-provisioned",
        "no-pending-no-tx",
        "pre-tx-winner-no-provision",
        "pre-tx-banned-refused",
        "intervening-banned-refused",
        "persistent-p2002-refused",
        "p2002-retry-recovered",
        "p2002-then-raw-error",
        "raw-error-rethrown",
        "banned-entra-refused",
        "malformed-entra-refused",
        "missing-entra-refused",
        "linked-inactive-refused",
        "email-collision-refused",
      ],
      constructed: [
        {
          name: "dedup-local-and-entra",
          enters: ["dedup-local-and-entra"],
          build: (): RefsHistory => ({
            refs: ["local-linked", "entra-linked", "local-1", "local-1"],
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "dedup-mixed-case-oid",
          enters: ["dedup-mixed-case-oid"],
          build: (): RefsHistory => ({
            refs: ["entra-a", "entra-a-upper"],
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "new-provisioned",
          enters: ["new-provisioned"],
          build: (): RefsHistory => ({
            refs: ["local-1", "entra-a", "entra-a"],
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "no-pending-no-tx",
          enters: ["no-pending-no-tx"],
          build: (): RefsHistory => ({
            refs: ["local-1"],
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "pre-tx-winner-no-provision",
          enters: ["pre-tx-winner-no-provision"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "pre-tx-winner",
          }),
        },
        {
          name: "pre-tx-banned-refused",
          enters: ["pre-tx-banned-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "pre-tx-banned",
          }),
        },
        {
          name: "pre-tx-banned-after-a-collision",
          enters: ["pre-tx-banned-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-email-collision", "entra-a"],
            linkedInactive: false,
            race: "pre-tx-banned",
          }),
        },
        {
          name: "pre-tx-winner-with-another-email",
          enters: ["pre-tx-winner-no-provision"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "pre-tx-winner-renamed",
          }),
        },
        {
          name: "intervening-banned-refused",
          enters: ["intervening-banned-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "intervening-banned",
          }),
        },
        {
          name: "persistent-p2002-refused",
          enters: ["persistent-p2002-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "persistent-p2002",
          }),
        },
        {
          name: "p2002-retry-recovered",
          enters: ["p2002-retry-recovered"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "single-p2002-then-ok",
          }),
        },
        {
          name: "p2002-then-raw-error",
          enters: ["p2002-then-raw-error"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "p2002-then-raw-error",
          }),
        },
        {
          name: "raw-error-rethrown",
          enters: ["raw-error-rethrown"],
          build: (): RefsHistory => ({
            refs: ["entra-a"],
            linkedInactive: false,
            race: "raw-error",
          }),
        },
        {
          name: "banned-entra-refused",
          enters: ["banned-entra-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a", "entra-banned"],
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "malformed-entra-refused",
          enters: ["malformed-entra-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a", "entra-malformed"],
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "missing-entra-refused",
          enters: ["missing-entra-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a", "entra-missing"],
            linkedInactive: false,
            race: "none",
          }),
        },
        {
          name: "linked-inactive-refused",
          enters: ["linked-inactive-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a", "entra-linked-inactive"],
            linkedInactive: true,
            race: "none",
          }),
        },
        {
          name: "email-collision-refused",
          enters: ["email-collision-refused"],
          build: (): RefsHistory => ({
            refs: ["entra-a", "entra-email-collision"],
            linkedInactive: false,
            race: "none",
          }),
        },
      ],
    },
    model: (h) => {
      const seenOids = new Set<string>();
      const pendingOids = new Set<string>();
      let lookupCalls = 0;
      const forceLinkedInactive =
        h.linkedInactive || h.refs.includes("entra-linked-inactive");

      for (const token of new Set(h.refs)) {
        if (token === "entra-malformed") {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message: "Uno o più intervistatori Spindox non sono validi",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls: 0,
            states: ["malformed-entra-refused"],
          };
        }
        const oid = oidOfRefToken(token);
        if (!oid || seenOids.has(oid)) continue;
        seenOids.add(oid);
        lookupCalls++;

        if (token === "entra-missing") {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message: "Dipendente Spindox non trovato o non attivo",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls: 0,
            states: ["missing-entra-refused"],
          };
        }
        if (oid === OID_B && forceLinkedInactive) {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message: "Dipendente Spindox non trovato o non attivo",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls: 0,
            states: ["linked-inactive-refused"],
          };
        }
        if (token === "entra-banned") {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message: "Uno o più intervistatori risultano bloccati nell'app",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls: 0,
            states: ["banned-entra-refused"],
          };
        }
        if (oid === OID_A || oid === OID_COLLISION) {
          pendingOids.add(oid);
        }
      }

      const hasPending = pendingOids.size > 0;
      const hasA = pendingOids.has(OID_A);
      const hasCollision = pendingOids.has(OID_COLLISION);

      if (hasPending) {
        if (h.race === "raw-error") {
          return {
            ok: false as const,
            kind: "other" as const,
            message: SENTINEL_RAW_ERROR.message,
            expectExactThrown: true,
            lookupCalls,
            transactionCalls: 1,
            states: ["raw-error-rethrown"],
          };
        }
        if (h.race === "p2002-then-raw-error") {
          return {
            ok: false as const,
            kind: "other" as const,
            message: SENTINEL_RAW_ERROR.message,
            expectExactThrown: true,
            lookupCalls,
            transactionCalls: 2,
            states: ["p2002-then-raw-error"],
          };
        }
        if (h.race === "persistent-p2002") {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message:
              "Esiste già un account locale con questa email non collegato a questo profilo Spindox",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls: 2,
            states: ["persistent-p2002-refused"],
          };
        }
        if (h.race === "pre-tx-banned" && hasA) {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message: "Uno o più intervistatori risultano bloccati nell'app",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls: 1,
            states: ["pre-tx-banned-refused"],
          };
        }
        // Blocked while the batch runs: known only when A's turn comes
        if (
          h.race === "intervening-banned" &&
          hasA &&
          [...pendingOids][0] === OID_A
        ) {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message: "Uno o più intervistatori risultano bloccati nell'app",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls: 1,
            states: ["intervening-banned-refused"],
          };
        }
        if (hasCollision) {
          return {
            ok: false as const,
            kind: "user-error" as const,
            message:
              "Esiste già un account locale con questa email non collegato a questo profilo Spindox",
            expectExactThrown: false,
            lookupCalls,
            transactionCalls:
              h.race === "single-p2002-then-ok" && hasA ? 2 : 1,
            states: ["email-collision-refused"],
          };
        }
      }

      const states: string[] = [];
      if (h.refs.includes("local-linked") && h.refs.includes("entra-linked")) {
        states.push("dedup-local-and-entra");
      }
      if (h.refs.includes("entra-a") && h.refs.includes("entra-a-upper")) {
        states.push("dedup-mixed-case-oid");
      }
      if (!hasPending) {
        states.push("no-pending-no-tx");
      } else if (h.race.startsWith("pre-tx-winner") && hasA) {
        states.push("pre-tx-winner-no-provision");
      } else if (h.race === "single-p2002-then-ok" && hasA) {
        states.push("p2002-retry-recovered");
      } else if (hasA) {
        states.push("new-provisioned");
      }

      const seen = new Set<string>();
      const ids: string[] = [];
      let provisionedAny = false;
      for (const token of h.refs) {
        const canonical =
          token === "local-1"
            ? "user-1"
            : token === "local-linked" ||
                token === "entra-b" ||
                token === "entra-linked"
              ? "user-2"
              : "NEW_A";
        if (
          (token === "entra-a" || token === "entra-a-upper") &&
          !(
            (h.race.startsWith("pre-tx-winner") ||
              h.race === "single-p2002-then-ok") &&
            hasA
          )
        ) {
          provisionedAny = true;
        }
        if (!seen.has(canonical)) {
          seen.add(canonical);
          ids.push(canonical);
        }
      }

      return {
        ok: true as const,
        ids,
        provisionedAny,
        lookupCalls,
        transactionCalls: !hasPending
          ? 0
          : h.race === "single-p2002-then-ok" && hasA
            ? 2
            : 1,
        states,
      };
    },
    reached: (_h, _trace, expected) => expected.states,
    driver: async (h, observe) => {
      const mem = createMemoryPrisma();
      mem.load({
        user: [
          {
            id: "user-1",
            name: "Local One",
            email: "local1@spindox.it",
            actor: "interviewer",
            role: "user",
            banned: false,
            emailVerified: true,
          },
          {
            id: "user-2",
            name: "Elena Bianchi",
            email: "elena.bianchi@spindox.it",
            actor: "owner",
            role: "user",
            banned: false,
            emailVerified: true,
          },
          {
            id: "user-3",
            name: "Luca Verdi",
            email: "luca.verdi@spindox.it",
            actor: "interviewer",
            role: "user",
            banned: true,
            emailVerified: true,
          },
          {
            id: "user-legacy",
            name: "Legacy Local",
            email: "legacy.local@spindox.it",
            actor: "admin",
            role: "admin",
            banned: false,
            emailVerified: true,
          },
        ],
        account: [
          {
            id: "account-1",
            providerId: "microsoft",
            accountId: OID_B,
            userId: "user-2",
          },
          {
            id: "account-2",
            providerId: "microsoft",
            accountId: OID_C,
            userId: "user-3",
          },
        ],
      });

      const counters = {
        userCreateCalls: 0,
        userFindCalls: 0,
        transactionCalls: 0,
        lastUserCreateSelect: null as Record<string, boolean> | null,
      };
      let lookupCalls = 0;
      let baselineAfterInject: Record<string, Record<string, unknown>[]> | null =
        null;
      const before = mem.snapshot();
      const nonEntraParsedNull = parseEntraRef("user-1") === null;
      const forceLinkedInactive =
        h.linkedInactive || h.refs.includes("entra-linked-inactive");
      const hasA =
        h.refs.includes("entra-a") || h.refs.includes("entra-a-upper");
      const effectiveRace: RaceMode =
        (h.race.startsWith("pre-tx-") ||
          h.race === "intervening-banned" ||
          h.race === "single-p2002-then-ok") &&
        !hasA
          ? "none"
          : h.race;

      const db = wrapDbWithRace(mem, effectiveRace, DIRECTORY[OID_A]!, {
        counters,
        onInjected: (snap) => {
          baselineAfterInject = snap;
        },
      });

      try {
        const result = await resolveInterviewerRefs(
          db,
          h.refs.map(refValue),
          async (oid) => {
            lookupCalls++;
            if (forceLinkedInactive && oid === OID_B) return null;
            return DIRECTORY[oid] ?? null;
          },
        );
        const createdA = (mem.tables.account ?? []).find(
          (acc) => acc.providerId === "microsoft" && acc.accountId === OID_A,
        );
        const normalizedIds = result.ids.map((id) =>
          createdA && id === String(createdA.userId) ? "NEW_A" : id,
        );
        observe("result", {
          ok: true,
          ids: normalizedIds,
          provisionedAny: result.provisionedAny,
          lookupCalls,
          transactionCalls: counters.transactionCalls,
          nonEntraParsedNull,
        } satisfies RefsObserved);
      } catch (error) {
        const after = mem.snapshot();
        const baseline = baselineAfterInject ?? before;
        observe("result", {
          ...toErrorOutcome(error),
          exactThrown: error === SENTINEL_RAW_ERROR,
          sameTables:
            JSON.stringify(snapshotUsers(baseline)) ===
              JSON.stringify(snapshotUsers(after)) &&
            JSON.stringify(snapshotAccounts(baseline)) ===
              JSON.stringify(snapshotAccounts(after)),
          lookupCalls,
          transactionCalls: counters.transactionCalls,
          nonEntraParsedNull,
        } satisfies RefsObserved);
      }
    },
    check: (_h, trace, expected): Verdict => {
      const actual = observationOf<RefsObserved>(trace, "result");
      const parseCheck =
        differs("nonEntraParsedNull", LAW_REFS, actual.nonEntraParsedNull, true) ??
        differs("lookupCalls", LAW_REFS, actual.lookupCalls, expected.lookupCalls) ??
        differs(
          "transactionCalls",
          LAW_REFS,
          actual.transactionCalls,
          expected.transactionCalls,
        );
      if (parseCheck) return parseCheck;

      if (!expected.ok) {
        if (actual.ok) {
          return violation("result", "expected refusal, got ok", LAW_REFS);
        }
        return (
          differs("outcome.kind", LAW_REFS, actual.kind, expected.kind) ??
          differs("message", LAW_REFS, actual.message, expected.message) ??
          differs(
            "exactThrown",
            LAW_REFS,
            actual.exactThrown,
            expected.expectExactThrown,
          ) ??
          differs("sameTables", LAW_REFS, actual.sameTables, true) ??
          pass
        );
      }
      if (!actual.ok) {
        return violation(
          "result",
          `expected ok, got ${actual.kind}: ${actual.message}`,
          LAW_REFS,
        );
      }
      return (
        differs("ids", LAW_REFS, actual.ids, expected.ids) ??
        differs(
          "provisionedAny",
          LAW_REFS,
          actual.provisionedAny,
          expected.provisionedAny,
        ) ??
        pass
      );
    },
    calibrations: [
      {
        name: "rejects-duplicate-canonical-ids",
        law: LAW_REFS,
        history: { constructed: "dedup-local-and-entra" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            ids: ["user-2", "user-2", "user-1"],
          })),
      },
      {
        name: "rejects-partial-batch-provisioning",
        law: LAW_REFS,
        history: { constructed: "email-collision-refused" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            sameTables: false,
          })),
      },
    ],
  });

  // ---------------------------------------------------------------- Law 4

  type PocSeedUser = "admin-1" | "owner-1" | "interviewer-1" | "banned-1";
  type PocCookie =
    | "none"
    | "missing"
    | "admin-1"
    | "owner-1"
    | "interviewer-1"
    | "banned-1";

  type PocHistory = {
    signedIn: Exclude<PocSeedUser, "banned-1">;
    cookie: PocCookie;
  };

  type PocObserved = {
    user: PocUser | null;
    findUniqueCalls: number;
    lastSelect: Record<string, boolean> | null;
    wholeRead: boolean;
    crashed: boolean;
  };

  const POC_USERS: Record<PocSeedUser, PocUser> = {
    "admin-1": {
      id: "admin-1",
      name: "Admin One",
      email: "admin@spindox.it",
      actor: "admin",
      role: "admin",
      banned: false,
      emailVerified: true,
      image: "https://example.com/admin.png",
    },
    "owner-1": {
      id: "owner-1",
      name: "Owner One",
      email: "owner@spindox.it",
      actor: "owner",
      role: "user",
      banned: false,
      emailVerified: true,
      image: "https://example.com/owner.png",
    },
    "interviewer-1": {
      id: "interviewer-1",
      name: "Interviewer One",
      email: "interviewer@spindox.it",
      actor: "interviewer",
      role: "user",
      banned: false,
      emailVerified: true,
      image: "https://example.com/interviewer.png",
    },
    "banned-1": {
      id: "banned-1",
      name: "Banned One",
      email: "banned@spindox.it",
      actor: "admin",
      role: "admin",
      banned: true,
      emailVerified: true,
      image: null,
    },
  };

  const pocArb: fc.Arbitrary<PocHistory> = fc.record({
    signedIn: fc.constantFrom("admin-1", "owner-1", "interviewer-1"),
    cookie: fc.constantFrom(
      "none",
      "missing",
      "admin-1",
      "owner-1",
      "interviewer-1",
      "banned-1",
    ),
  });

  oracleProperty({
    id: "entra-identity/poc-admin-only",
    owns: ["lib/services/poc-identity.ts#resolvePocUser"],
    law: {
      statement:
        "For every signed-in user and any dr-poc-user cookie value, resolvePocUser returns another user if and only if the signed-in user has actor === 'admin' and the target exists and is not banned; for every owner or interviewer, it always returns the signed-in user.",
      authority: AUTHORITY,
      limits:
        "Caller passes a fresh, non-banned signedIn row loaded from the database.",
    },
    histories: {
      arbitrary: pocArb,
      runs: 50,
      fixedSeeds: [20261221],
      states: [
        "admin-switches",
        "non-admin-blocked",
        "admin-banned-target",
        "admin-missing-target",
        "admin-no-cookie",
      ],
      constructed: [
        {
          name: "admin-switches",
          enters: ["admin-switches"],
          build: (): PocHistory => ({ signedIn: "admin-1", cookie: "owner-1" }),
        },
        {
          name: "non-admin-blocked",
          enters: ["non-admin-blocked"],
          build: (): PocHistory => ({
            signedIn: "interviewer-1",
            cookie: "admin-1",
          }),
        },
        {
          name: "admin-banned-target",
          enters: ["admin-banned-target"],
          build: (): PocHistory => ({
            signedIn: "admin-1",
            cookie: "banned-1",
          }),
        },
        {
          name: "admin-missing-target",
          enters: ["admin-missing-target"],
          build: (): PocHistory => ({
            signedIn: "admin-1",
            cookie: "missing",
          }),
        },
        {
          name: "admin-no-cookie",
          enters: ["admin-no-cookie"],
          build: (): PocHistory => ({ signedIn: "admin-1", cookie: "none" }),
        },
      ],
    },
    model: (h) => {
      const fallback = POC_USERS[h.signedIn];
      const cookie = h.cookie;
      const states: string[] = [];
      if (fallback.actor !== "admin" && cookie !== "none") {
        states.push("non-admin-blocked");
      } else if (fallback.actor === "admin" && cookie === "none") {
        states.push("admin-no-cookie");
      } else if (fallback.actor === "admin" && cookie === "missing") {
        states.push("admin-missing-target");
      } else if (fallback.actor === "admin" && cookie === "banned-1") {
        states.push("admin-banned-target");
      } else if (fallback.actor === "admin") {
        states.push("admin-switches");
      }

      const shouldQuery = fallback.actor === "admin" && cookie !== "none";
      const resolvedUser =
        fallback.actor !== "admin" || cookie === "none" || cookie === "missing"
          ? fallback
          : POC_USERS[cookie].banned
            ? fallback
            : POC_USERS[cookie];

      return {
        user: resolvedUser,
        findUniqueCalls: shouldQuery ? 1 : 0,
        lastSelect: shouldQuery ? Object.fromEntries(POC_USER_FIELDS.map((field) => [field, true])) : null,
        states,
      };
    },
    reached: (_h, _trace, expected) => expected.states,
    driver: async (h, observe) => {
      const mem = createMemoryPrisma();
      mem.load({ user: Object.values(POC_USERS) });
      mem.clearReads();

      const fallback = POC_USERS[h.signedIn];
      const cookieId = h.cookie === "none" ? undefined : h.cookie;
      let findUniqueCalls = 0;
      let lastSelect: Record<string, boolean> | null = null;

      const baseUser = (mem.client as unknown as { user: Record<string, unknown> }).user;
      const client = databaseOver({
        user: {
          findUnique: async (args: { select?: Record<string, boolean> }) => {
            findUniqueCalls++;
            lastSelect = args.select ?? null;
            return (baseUser.findUnique as (a: unknown) => Promise<unknown>)(args);
          },
        },
      });

      try {
        const resolved = await resolvePocUser(client, cookieId, fallback);
        observe("resolved", {
          user: resolved,
          findUniqueCalls,
          lastSelect,
          wholeRead: mem
            .reads()
            .some((entry) => entry.read.includes("poc-identity") && entry.whole),
          crashed: false,
        } satisfies PocObserved);
      } catch {
        observe("resolved", {
          user: null,
          findUniqueCalls,
          lastSelect,
          wholeRead: false,
          crashed: true,
        } satisfies PocObserved);
      }
    },
    check: (_h, trace, expected): Verdict => {
      const actual = observationOf<PocObserved>(trace, "resolved");
      return (
        differs("crashed", LAW_POC, actual.crashed, false) ??
        differs("findUniqueCalls", LAW_POC, actual.findUniqueCalls, expected.findUniqueCalls) ??
        differs("lastSelect", LAW_POC, actual.lastSelect, expected.lastSelect) ??
        differs("wholeRead", LAW_POC, actual.wholeRead, false) ??
        differs("user", LAW_POC, actual.user, expected.user) ??
        pass
      );
    },
    calibrations: [
      {
        name: "rejects-non-admin-escalation",
        law: LAW_POC,
        history: { constructed: "non-admin-blocked" },
        corrupt: (trace) =>
          editCheckpoint(trace, "resolved", (value) => ({
            ...value,
            user: POC_USERS["admin-1"],
          })),
      },
    ],
  });
});
