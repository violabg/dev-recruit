/**
 * This oracle owns safe administrator user deletion and reference counting,
 * checked on the database rows and return values of `readUserDeletionSummary`
 * and `deleteUser`. It owns `lib/services/user-deletion.ts`.
 *
 * ```ts
 * readUserDeletionSummary(db, userId)
 * // → exact counts of interview participations (phaseInterviewers, sessionInterviewers, sessionFeedbacks)
 * //   and transferable owned/authored rows (ownedPositions, positions, candidates, exercises, questions, evaluations)
 * deleteUser(db, { actorId, targetId, reassignToUserId })
 * // → refuses self, missing target, last active admin, or any interview participant (nothing written)
 * // → when transferable refs > 0, refuses missing/self/banned recipient or interviewer recipient for owned positions
 * // → otherwise reassigns owned/authored records and nullable audit refs atomically, deletes target (cascading accounts/sessions), and preserves all domain rows
 * ```
 *
 * For every request to delete a user by an administrator, `deleteUser` refuses
 * self-deletion, a missing user, the last active administrator, or any user
 * participating in phase defaults, interview sessions, or submitted feedbacks
 * (writing nothing). When the user owns or authored positions, candidates,
 * exercises, questions, or evaluations, `deleteUser` requires an active
 * recipient (`owner` or `admin` whenever `ownedPositions > 0`, never the
 * target itself) and atomically reassigns every transferable record and
 * nullable audit attribution before deleting the target user so no domain
 * row is lost to cascade deletion (Decision by Paolo Bernardini (GitHub
 * violabg), 2026-12-21).
 */
import { differs, oracleProperty, pass, violation } from "@tanstack/oracles";
import type { Observation, Verdict } from "@tanstack/oracles";
import fc from "fast-check";
import { describe } from "vitest";
import type { ActorType } from "@/lib/db-types";
import {
  DELETE_SELF_MESSAGE,
  deleteUser,
  INTERVIEW_REFS_MESSAGE,
  readUserDeletionSummary,
  RECIPIENT_OWNER_REQUIRED_MESSAGE,
  RECIPIENT_REQUIRED_MESSAGE,
  RECIPIENT_SELF_MESSAGE,
  RECIPIENT_UNAVAILABLE_MESSAGE,
  USER_NOT_FOUND_MESSAGE,
  type DeleteUserResult,
  type UserDeletionSummary,
} from "@/lib/services/user-deletion";
import { UserError } from "@/lib/services/user-error";
import { databaseOver } from "../../mocks/memory-db";
import { createMemoryPrisma } from "../../mocks/memory-prisma";

const AUTHORITY =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-21: Safe admin user deletion with interview-history protection and atomic reassignment approved in conversation";

const LAW_DELETE = "safe-user-deletion";

type TargetKind =
  | "self"
  | "missing"
  | "last-admin"
  | "banned-admin"
  | "second-admin"
  | "interviewer";

type RecipientKind =
  | "none"
  | "spaces"
  | "self"
  | "missing"
  | "banned"
  | "interviewer"
  | "owner"
  | "admin";

type DeletionHistory = {
  targetKind: TargetKind;
  recipientKind: RecipientKind;
  phaseInterviewers: boolean;
  sessionInterviewers: boolean;
  sessionFeedbacks: boolean;
  ownedPositions: boolean;
  createdPositions: boolean;
  candidates: boolean;
  exercises: boolean;
  questions: boolean;
  evaluations: boolean;
  auditRefs: boolean;
};

type CountsSnapshot = {
  users: string[];
  accounts: string[];
  sessions: string[];
  positions: Array<{ id: string; ownerId: string; createdBy: string }>;
  candidates: Array<{ id: string; createdBy: string }>;
  exercises: Array<{ id: string; createdBy: string }>;
  questions: Array<{ id: string; createdBy: string }>;
  evaluations: Array<{ id: string; createdBy: string }>;
  applications: Array<{ id: string; triagedBy: string | null; decidedBy: string | null }>;
  applicationPhases: Array<{ id: string; decidedBy: string | null }>;
  phaseSessions: Array<{ id: string; createdBy: string | null }>;
};

type DeletionObserved = {
  ok: boolean;
  kind?: "user-error" | "other";
  message?: string;
  result?: DeleteUserResult;
  summary: UserDeletionSummary | null;
  sameTables: boolean;
  after: CountsSnapshot;
  txCalls: number;
  updateManyFields: string[];
  positionFindManyCalls: number;
  lastTargetSelect: Record<string, boolean> | null;
  wholeRead: boolean;
};

function snapshotTables(
  tables: Record<string, Record<string, unknown>[]>,
): CountsSnapshot {
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  return {
    users: (tables.user ?? []).map((r) => String(r.id)).sort(),
    accounts: (tables.account ?? []).map((r) => String(r.id)).sort(),
    sessions: (tables.session ?? []).map((r) => String(r.id)).sort(),
    positions: (tables.position ?? [])
      .map((r) => ({
        id: String(r.id),
        ownerId: String(r.ownerId),
        createdBy: String(r.createdBy),
      }))
      .sort(byId),
    candidates: (tables.candidate ?? [])
      .map((r) => ({ id: String(r.id), createdBy: String(r.createdBy) }))
      .sort(byId),
    exercises: (tables.exercise ?? [])
      .map((r) => ({ id: String(r.id), createdBy: String(r.createdBy) }))
      .sort(byId),
    questions: (tables.question ?? [])
      .map((r) => ({ id: String(r.id), createdBy: String(r.createdBy) }))
      .sort(byId),
    evaluations: (tables.evaluation ?? [])
      .map((r) => ({ id: String(r.id), createdBy: String(r.createdBy) }))
      .sort(byId),
    applications: (tables.application ?? [])
      .map((r) => ({
        id: String(r.id),
        triagedBy: r.triagedBy == null ? null : String(r.triagedBy),
        decidedBy: r.decidedBy == null ? null : String(r.decidedBy),
      }))
      .sort(byId),
    applicationPhases: (tables.applicationPhase ?? [])
      .map((r) => ({
        id: String(r.id),
        decidedBy: r.decidedBy == null ? null : String(r.decidedBy),
      }))
      .sort(byId),
    phaseSessions: (tables.phaseSession ?? [])
      .map((r) => ({
        id: String(r.id),
        createdBy: r.createdBy == null ? null : String(r.createdBy),
      }))
      .sort(byId),
  };
}

function observationOf<T>(
  trace: ReadonlyArray<Observation>,
  checkpoint: string,
): T {
  return trace.find((item) => item.checkpoint === checkpoint)?.value as T;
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

const deletionArb: fc.Arbitrary<DeletionHistory> = fc.record({
  targetKind: fc.constantFrom<TargetKind>(
    "self",
    "missing",
    "last-admin",
    "banned-admin",
    "second-admin",
    "interviewer",
  ),
  recipientKind: fc.constantFrom<RecipientKind>(
    "none",
    "spaces",
    "self",
    "missing",
    "banned",
    "interviewer",
    "owner",
    "admin",
  ),
  phaseInterviewers: fc.boolean(),
  sessionInterviewers: fc.boolean(),
  sessionFeedbacks: fc.boolean(),
  ownedPositions: fc.boolean(),
  createdPositions: fc.boolean(),
  candidates: fc.boolean(),
  exercises: fc.boolean(),
  questions: fc.boolean(),
  evaluations: fc.boolean(),
  auditRefs: fc.boolean(),
});

function actorIdOf(h: DeletionHistory): string {
  return h.targetKind === "self" ? "actor-admin" : "actor-admin";
}

function recipientIdOf(kind: RecipientKind): string | null | undefined {
  switch (kind) {
    case "none":
      return undefined;
    case "spaces":
      return "   ";
    case "self":
      return "target-user";
    case "missing":
      return "missing-recipient";
    case "banned":
      return "rec-banned";
    case "interviewer":
      return "rec-interviewer";
    case "owner":
      return "rec-owner";
    case "admin":
      return "actor-admin";
  }
}

function buildSeed(h: DeletionHistory): Record<string, Record<string, unknown>[]> {
  const users: Array<{
    id: string;
    name: string;
    email: string;
    actor: ActorType;
    role: string;
    banned: boolean;
    emailVerified: boolean;
  }> = [
    {
      id: "other-user",
      name: "Other Owner",
      email: "other@spindox.it",
      actor: "owner",
      role: "user",
      banned: false,
      emailVerified: true,
    },
    {
      id: "rec-owner",
      name: "Recipient Owner",
      email: "rec.owner@spindox.it",
      actor: "owner",
      role: "user",
      banned: false,
      emailVerified: true,
    },
    {
      id: "rec-interviewer",
      name: "Recipient Interviewer",
      email: "rec.int@spindox.it",
      actor: "interviewer",
      role: "user",
      banned: false,
      emailVerified: true,
    },
    {
      id: "rec-banned",
      name: "Recipient Banned",
      email: "rec.banned@spindox.it",
      actor: "admin",
      role: "admin",
      banned: true,
      emailVerified: true,
    },
  ];

  users.push({
    id: "actor-admin",
    name: "Actor Admin",
    email: "actor.admin@spindox.it",
    actor: h.targetKind === "last-admin" ? "owner" : "admin",
    role: h.targetKind === "last-admin" ? "user" : "admin",
    banned: false,
    emailVerified: true,
  });

  if (h.targetKind === "self") {
    // actorId === targetId handled directly
  } else if (h.targetKind !== "missing") {
    const actor: ActorType =
      h.targetKind === "last-admin" ||
      h.targetKind === "banned-admin" ||
      h.targetKind === "second-admin"
        ? "admin"
        : "interviewer";
    users.push({
      id: "target-user",
      name: "Target User",
      email: "target@spindox.it",
      actor,
      role: actor === "admin" ? "admin" : "user",
      banned: h.targetKind === "banned-admin",
      emailVerified: true,
    });
  }

  const targetId = h.targetKind === "self" ? "actor-admin" : "target-user";
  const hasTarget = h.targetKind !== "missing";

  const positions: Record<string, unknown>[] = [];
  if (hasTarget && h.ownedPositions) {
    positions.push({
      id: "pos-owned",
      title: "Owned Pos",
      ownerId: targetId,
      createdBy: "other-user",
    });
  }
  if (hasTarget && h.createdPositions) {
    positions.push({
      id: "pos-created",
      title: "Created Pos",
      ownerId: "other-user",
      createdBy: targetId,
    });
  }
  if (hasTarget && h.ownedPositions && h.createdPositions) {
    positions.push({
      id: "pos-both",
      title: "Both Pos",
      ownerId: targetId,
      createdBy: targetId,
    });
  }
  positions.push({
    id: "pos-other",
    title: "Other Pos",
    ownerId: "other-user",
    createdBy: "other-user",
  });

  const phasePreparation: Record<string, unknown>[] = [
    { id: "prep-1", positionPhaseId: "pp-1" },
  ];
  const phasePreparationInterviewer: Record<string, unknown>[] = [
    { id: "ppi-other", preparationId: "prep-1", userId: "other-user" },
    ...(hasTarget && h.phaseInterviewers
      ? [{ id: "ppi-1", preparationId: "prep-1", userId: targetId }]
      : []),
  ];
  const sessionInterviewer: Record<string, unknown>[] = [
    { id: "si-other", sessionId: "sess-1", userId: "other-user" },
    ...(hasTarget && h.sessionInterviewers
      ? [{ id: "si-1", sessionId: "sess-1", userId: targetId }]
      : []),
  ];
  const sessionFeedback: Record<string, unknown>[] = [
    { id: "sf-other", sessionId: "sess-1", interviewerId: "other-user" },
    ...(hasTarget && h.sessionFeedbacks
      ? [{ id: "sf-1", sessionId: "sess-1", interviewerId: targetId }]
      : []),
  ];

  return {
    user: users,
    account: hasTarget
      ? [
          {
            id: "acc-target",
            providerId: "credential",
            accountId: "cred-1",
            userId: targetId,
          },
          {
            id: "acc-other",
            providerId: "microsoft",
            accountId: "oid-other",
            userId: "other-user",
          },
        ]
      : [
          {
            id: "acc-other",
            providerId: "microsoft",
            accountId: "oid-other",
            userId: "other-user",
          },
        ],
    session: hasTarget
      ? [
          { id: "s-target", token: "tok-target", userId: targetId },
          { id: "s-other", token: "tok-other", userId: "other-user" },
        ]
      : [{ id: "s-other", token: "tok-other", userId: "other-user" }],
    position: positions,
    positionPhase: [{ id: "pp-1", positionId: "pos-other", order: 0, name: "Tech" }],
    phasePreparation,
    phasePreparationInterviewer,
    candidate:
      hasTarget && h.candidates
        ? [
            { id: "cand-1", createdBy: targetId },
            { id: "cand-other", createdBy: "other-user" },
          ]
        : [{ id: "cand-other", createdBy: "other-user" }],
    exercise:
      hasTarget && h.exercises
        ? [
            { id: "ex-1", positionId: "pos-other", createdBy: targetId },
            { id: "ex-other", positionId: "pos-other", createdBy: "other-user" },
          ]
        : [{ id: "ex-other", positionId: "pos-other", createdBy: "other-user" }],
    question:
      hasTarget && h.questions
        ? [
            { id: "q-1", createdBy: targetId },
            { id: "q-other", createdBy: "other-user" },
          ]
        : [{ id: "q-other", createdBy: "other-user" }],
    evaluation:
      hasTarget && h.evaluations
        ? [
            { id: "ev-1", createdBy: targetId },
            { id: "ev-other", createdBy: "other-user" },
          ]
        : [{ id: "ev-other", createdBy: "other-user" }],
    application: [
      {
        id: "app-1",
        positionId: "pos-other",
        candidateId: "cand-other",
        triagedBy: hasTarget && h.auditRefs ? targetId : "other-user",
        decidedBy: hasTarget && h.auditRefs ? targetId : "other-user",
      },
    ],
    applicationPhase: [
      {
        id: "ap-1",
        applicationId: "app-1",
        positionPhaseId: "pp-1",
        decidedBy: hasTarget && h.auditRefs ? targetId : "other-user",
      },
    ],
    phaseSession: [
      {
        id: "sess-1",
        applicationPhaseId: "ap-1",
        createdBy: hasTarget && h.auditRefs ? targetId : "other-user",
      },
    ],
    sessionInterviewer,
    sessionFeedback,
  };
}

function emptyHistory(overrides: Partial<DeletionHistory> = {}): DeletionHistory {
  return {
    targetKind: "interviewer",
    recipientKind: "none",
    phaseInterviewers: false,
    sessionInterviewers: false,
    sessionFeedbacks: false,
    ownedPositions: false,
    createdPositions: false,
    candidates: false,
    exercises: false,
    questions: false,
    evaluations: false,
    auditRefs: false,
    ...overrides,
  };
}

function expectedSummary(h: DeletionHistory): UserDeletionSummary {
  const hasTarget = h.targetKind !== "missing";
  const ownedPositions =
    hasTarget && h.ownedPositions ? (h.createdPositions ? 2 : 1) : 0;
  const positions =
    hasTarget && h.createdPositions ? (h.ownedPositions ? 2 : 1) : 0;
  const candidates = hasTarget && h.candidates ? 1 : 0;
  const exercises = hasTarget && h.exercises ? 1 : 0;
  const questions = hasTarget && h.questions ? 1 : 0;
  const evaluations = hasTarget && h.evaluations ? 1 : 0;
  const phaseInterviewers = hasTarget && h.phaseInterviewers ? 1 : 0;
  const sessionInterviewers = hasTarget && h.sessionInterviewers ? 1 : 0;
  const sessionFeedbacks = hasTarget && h.sessionFeedbacks ? 1 : 0;

  return {
    interviewRefs: {
      phaseInterviewers,
      sessionInterviewers,
      sessionFeedbacks,
    },
    transferableRefs: {
      ownedPositions,
      positions,
      candidates,
      exercises,
      questions,
      evaluations,
    },
    totalInterviewRefs:
      phaseInterviewers + sessionInterviewers + sessionFeedbacks,
    totalTransferableRefs:
      ownedPositions +
      positions +
      candidates +
      exercises +
      questions +
      evaluations,
  };
}

function model(h: DeletionHistory) {
  const summary = expectedSummary(h);
  const seed = buildSeed(h);
  const before = snapshotTables(seed);
  const targetId = h.targetKind === "self" ? "actor-admin" : "target-user";
  const recipientId = recipientIdOf(h.recipientKind)?.trim() || null;

  if (h.targetKind === "self") {
    return {
      ok: false as const,
      message: DELETE_SELF_MESSAGE,
      summary,
      txCalls: 0,
      after: before,
      states: ["refused-self"],
    };
  }
  if (h.targetKind === "missing") {
    return {
      ok: false as const,
      message: USER_NOT_FOUND_MESSAGE,
      summary,
      txCalls: 1,
      after: before,
      states: ["refused-missing"],
    };
  }
  if (h.targetKind === "last-admin") {
    return {
      ok: false as const,
      message: "Deve restare almeno un amministratore attivo",
      summary,
      txCalls: 1,
      after: before,
      states: ["refused-last-admin"],
    };
  }
  if (summary.totalInterviewRefs > 0) {
    return {
      ok: false as const,
      message: INTERVIEW_REFS_MESSAGE,
      summary,
      txCalls: 1,
      after: before,
      states: ["refused-interview-refs"],
    };
  }

  const expectedUpdateManyFields: string[] = [];
  let reassignedToUserId: string | null = null;
  let reassignedPositionIds: string[] = [];
  let positionFindManyCalls = 0;

  const after: CountsSnapshot = structuredClone(before);

  if (summary.totalTransferableRefs > 0) {
    if (!recipientId) {
      return {
        ok: false as const,
        message: RECIPIENT_REQUIRED_MESSAGE,
        summary,
        txCalls: 1,
        after: before,
        states: ["refused-missing-recipient"],
      };
    }
    if (recipientId === targetId) {
      return {
        ok: false as const,
        message: RECIPIENT_SELF_MESSAGE,
        summary,
        txCalls: 1,
        after: before,
        states: ["refused-self-recipient"],
      };
    }
    if (h.recipientKind === "missing" || h.recipientKind === "banned") {
      return {
        ok: false as const,
        message: RECIPIENT_UNAVAILABLE_MESSAGE,
        summary,
        txCalls: 1,
        after: before,
        states: ["refused-unavailable-recipient"],
      };
    }
    if (
      summary.transferableRefs.ownedPositions > 0 &&
      h.recipientKind === "interviewer"
    ) {
      return {
        ok: false as const,
        message: RECIPIENT_OWNER_REQUIRED_MESSAGE,
        summary,
        txCalls: 1,
        after: before,
        states: ["refused-interviewer-for-positions"],
      };
    }

    reassignedToUserId = recipientId;
    if (
      summary.transferableRefs.ownedPositions > 0 ||
      summary.transferableRefs.positions > 0
    ) {
      positionFindManyCalls = 1;
      reassignedPositionIds = after.positions
        .filter((p) => p.ownerId === targetId || p.createdBy === targetId)
        .map((p) => p.id)
        .sort();
    }
    if (summary.transferableRefs.ownedPositions > 0) {
      expectedUpdateManyFields.push("position.ownerId");
      for (const p of after.positions) {
        if (p.ownerId === targetId) p.ownerId = recipientId;
      }
    }
    if (summary.transferableRefs.positions > 0) {
      expectedUpdateManyFields.push("position.createdBy");
      for (const p of after.positions) {
        if (p.createdBy === targetId) p.createdBy = recipientId;
      }
    }
    if (summary.transferableRefs.candidates > 0) {
      expectedUpdateManyFields.push("candidate.createdBy");
      for (const c of after.candidates) {
        if (c.createdBy === targetId) c.createdBy = recipientId;
      }
    }
    if (summary.transferableRefs.exercises > 0) {
      expectedUpdateManyFields.push("exercise.createdBy");
      for (const e of after.exercises) {
        if (e.createdBy === targetId) e.createdBy = recipientId;
      }
    }
    if (summary.transferableRefs.questions > 0) {
      expectedUpdateManyFields.push("question.createdBy");
      for (const q of after.questions) {
        if (q.createdBy === targetId) q.createdBy = recipientId;
      }
    }
    if (summary.transferableRefs.evaluations > 0) {
      expectedUpdateManyFields.push("evaluation.createdBy");
      for (const ev of after.evaluations) {
        if (ev.createdBy === targetId) ev.createdBy = recipientId;
      }
    }
    expectedUpdateManyFields.push(
      "application.triagedBy",
      "application.decidedBy",
      "applicationPhase.decidedBy",
      "phaseSession.createdBy",
    );
    for (const app of after.applications) {
      if (app.triagedBy === targetId) app.triagedBy = recipientId;
      if (app.decidedBy === targetId) app.decidedBy = recipientId;
    }
    for (const ap of after.applicationPhases) {
      if (ap.decidedBy === targetId) ap.decidedBy = recipientId;
    }
    for (const s of after.phaseSessions) {
      if (s.createdBy === targetId) s.createdBy = recipientId;
    }
  } else {
    // No transferable refs: cascade still deletes target's sessions & accounts, never domain rows
  }

  after.users = after.users.filter((id) => id !== targetId);
  after.accounts = after.accounts.filter((id) => id !== "acc-target");
  after.sessions = after.sessions.filter((id) => id !== "s-target");

  const states: string[] = [];
  if (summary.totalTransferableRefs === 0) {
    states.push("deleted-empty");
  } else if (
    summary.transferableRefs.ownedPositions > 0 &&
    h.recipientKind === "owner"
  ) {
    states.push("reassigned-positions-to-owner");
  } else if (
    summary.transferableRefs.ownedPositions === 0 &&
    h.recipientKind === "interviewer"
  ) {
    states.push("reassigned-non-positions-to-interviewer");
  } else {
    states.push("reassigned-and-deleted");
  }

  return {
    ok: true as const,
    summary,
    txCalls: 1,
    positionFindManyCalls,
    updateManyFields: expectedUpdateManyFields.sort(),
    result: {
      deletedUserId: targetId,
      reassignedToUserId,
      reassignedPositionIds,
    },
    after,
    states,
  };
}

describe("user deletion oracle", () => {
  oracleProperty({
    id: "user-deletion/safe-delete",
    owns: [
      "lib/services/user-deletion.ts#readUserDeletionSummary",
      "lib/services/user-deletion.ts#deleteUser",
    ],
    law: {
      statement:
        "For every admin deletion request, deleteUser refuses self-deletion, missing targets, the last active administrator, or interview participants; when transferable records exist it requires an active recipient (owner/admin for owned positions) and atomically reassigns all owned, authored, and nullable audit rows before deleting the user without losing any domain data.",
      authority: AUTHORITY,
      limits:
        "Runs against tests/mocks/memory-prisma.ts; actor authentication and admin checks live in deleteUserAction.",
    },
    histories: {
      arbitrary: deletionArb,
      runs: 120,
      fixedSeeds: [20261221],
      states: [
        "refused-self",
        "refused-missing",
        "refused-last-admin",
        "refused-interview-refs",
        "refused-missing-recipient",
        "refused-self-recipient",
        "refused-unavailable-recipient",
        "refused-interviewer-for-positions",
        "deleted-empty",
        "reassigned-positions-to-owner",
        "reassigned-non-positions-to-interviewer",
        "reassigned-and-deleted",
      ],
      constructed: [
        {
          name: "refused-self",
          enters: ["refused-self"],
          build: () => emptyHistory({ targetKind: "self" }),
        },
        {
          name: "refused-missing",
          enters: ["refused-missing"],
          build: () => emptyHistory({ targetKind: "missing" }),
        },
        {
          name: "refused-last-admin",
          enters: ["refused-last-admin"],
          build: () => emptyHistory({ targetKind: "last-admin" }),
        },
        {
          name: "refused-interview-refs",
          enters: ["refused-interview-refs"],
          build: () =>
            emptyHistory({
              sessionFeedbacks: true,
              ownedPositions: true,
              recipientKind: "admin",
            }),
        },
        {
          name: "refused-missing-recipient",
          enters: ["refused-missing-recipient"],
          build: () => emptyHistory({ exercises: true, recipientKind: "spaces" }),
        },
        {
          name: "refused-missing-recipient-undefined",
          enters: ["refused-missing-recipient"],
          build: () => emptyHistory({ exercises: true, recipientKind: "none" }),
        },
        {
          name: "refused-self-recipient",
          enters: ["refused-self-recipient"],
          build: () => emptyHistory({ exercises: true, recipientKind: "self" }),
        },
        {
          name: "refused-unavailable-recipient",
          enters: ["refused-unavailable-recipient"],
          build: () => emptyHistory({ exercises: true, recipientKind: "banned" }),
        },
        {
          name: "refused-interviewer-for-positions",
          enters: ["refused-interviewer-for-positions"],
          build: () =>
            emptyHistory({ ownedPositions: true, recipientKind: "interviewer" }),
        },
        {
          name: "deleted-empty",
          enters: ["deleted-empty"],
          build: () =>
            emptyHistory({
              targetKind: "banned-admin",
              recipientKind: "admin",
            }),
        },
        {
          name: "reassigned-candidates-only",
          enters: ["reassigned-and-deleted"],
          build: () =>
            emptyHistory({
              candidates: true,
              recipientKind: "admin",
            }),
        },
        {
          name: "reassigned-positions-to-owner",
          enters: ["reassigned-positions-to-owner"],
          build: () =>
            emptyHistory({
              targetKind: "second-admin",
              ownedPositions: true,
              createdPositions: true,
              candidates: true,
              exercises: true,
              questions: true,
              evaluations: true,
              auditRefs: true,
              recipientKind: "owner",
            }),
        },
        {
          name: "reassigned-non-positions-to-interviewer",
          enters: ["reassigned-non-positions-to-interviewer"],
          build: () =>
            emptyHistory({
              candidates: true,
              exercises: true,
              questions: true,
              evaluations: true,
              auditRefs: true,
              recipientKind: "interviewer",
            }),
        },
        {
          name: "reassigned-and-deleted",
          enters: ["reassigned-and-deleted"],
          build: () =>
            emptyHistory({
              ownedPositions: true,
              exercises: true,
              questions: true,
              auditRefs: true,
              recipientKind: "admin",
            }),
        },
      ],
    },
    model,
    reached: (_h, _trace, expected) => expected.states,
    driver: async (h, observe) => {
      const mem = createMemoryPrisma();
      mem.load(buildSeed(h));
      mem.trackReads();

  const before = snapshotTables(mem.tables);
      const targetId = h.targetKind === "self" ? "actor-admin" : "target-user";
      let summary: UserDeletionSummary | null = null;

      let txCalls = 0;
      let positionFindManyCalls = 0;
      let lastTargetSelect: Record<string, boolean> | null = null;
      const updateManyFields: string[] = [];
      const baseClient = mem.client as unknown as Record<string, unknown>;

      const wrapDelegate = (modelName: string, delegate: Record<string, unknown>) =>
        new Proxy(delegate, {
          get(target, prop) {
            if (modelName === "user" && prop === "findUnique") {
              return async (args: {
                where?: { id?: string };
                select?: Record<string, boolean>;
              }) => {
                if (args.where?.id === targetId && !lastTargetSelect) {
                  lastTargetSelect = args.select ?? null;
                }
                return (target.findUnique as (a: unknown) => Promise<unknown>)(
                  args,
                );
              };
            }
            if (prop === "updateMany") {
              return async (args: { data?: Record<string, unknown> }) => {
                for (const key of Object.keys(args.data ?? {})) {
                  updateManyFields.push(`${modelName}.${key}`);
                }
                return (target.updateMany as (a: unknown) => Promise<unknown>)(
                  args,
                );
              };
            }
            if (modelName === "position" && prop === "findMany") {
              return async (args: unknown) => {
                positionFindManyCalls++;
                return (target.findMany as (a: unknown) => Promise<unknown>)(
                  args,
                );
              };
            }
            return target[prop as string];
          },
        });

      const trackedClient = databaseOver(
        new Proxy(baseClient, {
          get(target, prop) {
            if (prop === "$transaction") {
              return async (callback: (tx: unknown) => Promise<unknown>) => {
                txCalls++;
                return (
                  target.$transaction as (
                    fn: (tx: unknown) => Promise<unknown>,
                  ) => Promise<unknown>
                )(async (tx) => {
                  const txProxy = new Proxy(tx as Record<string, unknown>, {
                    get(txTarget, txProp) {
                      const value = txTarget[txProp as string];
                      if (
                        typeof txProp === "string" &&
                        value &&
                        typeof value === "object"
                      ) {
                        return wrapDelegate(
                          txProp,
                          value as Record<string, unknown>,
                        );
                      }
                      return value;
                    },
                  });
                  return callback(txProxy);
                });
              };
            }
            return target[prop as string];
          },
        }),
      );

      try {
        summary = await readUserDeletionSummary(mem.db, targetId);
        const result = await deleteUser(trackedClient, {
          actorId: actorIdOf(h),
          targetId,
          reassignToUserId: recipientIdOf(h.recipientKind),
        });
        const after = snapshotTables(mem.tables);
        observe("result", {
          ok: true,
          result: {
            ...result,
            reassignedPositionIds: [...result.reassignedPositionIds].sort(),
          },
          summary,
          sameTables: JSON.stringify(before) === JSON.stringify(after),
          after,
          txCalls,
          updateManyFields: updateManyFields.sort(),
          positionFindManyCalls,
          lastTargetSelect,
          wholeRead: mem
            .reads()
            .some(
              (entry) => entry.read.includes("user-deletion") && entry.whole,
            ),
        } satisfies DeletionObserved);
      } catch (error) {
        const after = snapshotTables(mem.tables);
        observe("result", {
          ok: false,
          kind: error instanceof UserError ? "user-error" : "other",
          message: error instanceof Error ? error.message : String(error),
          summary,
          sameTables: JSON.stringify(before) === JSON.stringify(after),
          after,
          txCalls,
          updateManyFields: updateManyFields.sort(),
          positionFindManyCalls,
          lastTargetSelect,
          wholeRead: mem
            .reads()
            .some(
              (entry) => entry.read.includes("user-deletion") && entry.whole,
            ),
        } satisfies DeletionObserved);
      }
    },
    check: (_h, trace, expected): Verdict => {
      const actual = observationOf<DeletionObserved>(trace, "result");
      const common =
        differs("wholeRead", LAW_DELETE, actual.wholeRead, false) ??
        differs("summary", LAW_DELETE, actual.summary, expected.summary) ??
        differs("txCalls", LAW_DELETE, actual.txCalls, expected.txCalls) ??
        differs(
          "lastTargetSelect",
          LAW_DELETE,
          actual.lastTargetSelect,
          expected.txCalls === 0 ? null : { id: true, actor: true, banned: true },
        ) ??
        differs("after", LAW_DELETE, actual.after, expected.after);
      if (common) return common;

      if (!expected.ok) {
        if (actual.ok) {
          return violation("result", "expected refusal, got ok", LAW_DELETE);
        }
        return (
          differs("kind", LAW_DELETE, actual.kind, "user-error") ??
          differs("message", LAW_DELETE, actual.message, expected.message) ??
          differs("sameTables", LAW_DELETE, actual.sameTables, true) ??
          pass
        );
      }
      if (!actual.ok) {
        return violation(
          "result",
          `expected ok, got ${actual.kind}: ${actual.message}`,
          LAW_DELETE,
        );
      }
      return (
        differs("result", LAW_DELETE, actual.result, expected.result) ??
        differs(
          "updateManyFields",
          LAW_DELETE,
          actual.updateManyFields,
          expected.updateManyFields,
        ) ??
        differs(
          "positionFindManyCalls",
          LAW_DELETE,
          actual.positionFindManyCalls,
          expected.positionFindManyCalls,
        ) ??
        pass
      );
    },
    calibrations: [
      {
        name: "rejects-cascade-loss-of-exercises",
        law: LAW_DELETE,
        history: { constructed: "reassigned-and-deleted" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            after: {
              ...(value.after as CountsSnapshot),
              exercises: [
                { id: "ex-other", createdBy: "other-user" },
              ],
            },
          })),
      },
      {
        name: "rejects-deleting-last-active-admin",
        law: LAW_DELETE,
        history: { constructed: "refused-last-admin" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            ok: true,
          })),
      },
      {
        name: "rejects-interviewer-for-owned-positions",
        law: LAW_DELETE,
        history: { constructed: "refused-interviewer-for-positions" },
        corrupt: (trace) =>
          editCheckpoint(trace, "result", (value) => ({
            ...value,
            ok: true,
          })),
      },
    ],
  });
});
