/**
 * The board and "Le mie azioni" must identify the work that belongs to
 * each person. The same applications feed the detail and decision reads.
 *
 * ```ts
 * getActionCenterData() // → one preparation per needed phase, even for two candidates
 * getApplicationsByPosition("B") // → newest first, with the current phase
 * getApplicationFor("a0", owner) // → current CV evaluation in triage
 * getFinalDecisionFor("a0", interviewer) // → null
 * ```
 *
 * Decision by Paolo Bernardini (GitHub violabg), 2026-12-13.
 * For every open application, triage needs the first phase and an active
 * phase needs itself and its successor. Only unprepared phases appear,
 * once per position and phase. A stopped path generates no preparation.
 * For every card and action, the candidate, owner, phase, session, status,
 * dates and ordered queues must point to the records that caused the work.
 * For every detail read, preserve role-visible phases, CV and decision data
 * even with missing relations. For every board and queue read, declare the
 * collection and entity refresh tags and the minutes profile.
 *
 * The model starts with path indices and tasks, then the driver stores the
 * corresponding records in deliberately different orders. Dates are compared
 * as milliseconds. Ties and queues without a specified order are free.
 * The cache check observes declarations only. Next.js handles expiration.
 */
import { differs, oracleProperty, pass, type Observation } from "@tanstack/oracles";
import { vi } from "vitest";
import { cacheLife, cacheTag } from "next/cache";
import { memoryPrisma } from "../../mocks/memory-prisma";
import {
  getActionCenterData,
  getApplicationFor,
  getApplicationsByPosition,
  getFinalDecisionFor,
} from "@/lib/data/applications";

vi.mock("@/lib/db", async () => ({
  db: (await import("../../mocks/memory-prisma")).memoryPrisma.db,
}));

const authority =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13. See tests/lib/data/applications.test.ts, knowledge/domain_model.md and the cache contract in lib/data/applications.ts.";
const tasks = [
  "triage",
  "plan",
  "ready",
  "scheduled",
  "in_progress",
  "completed",
  "final",
  "stopped",
  "empty",
  "pendingWithSession",
  "decided",
  "mixed",
  "between",
] as const;
type Task = (typeof tasks)[number];
type History = { task: Task; index: number; prepared: number };
const enumerated = tasks.flatMap((task) =>
  [0, 1, 2].map((index) => ({ task, index, prepared: index === 1 ? 1 : (index + 1) % 3 })),
);
enumerated.push({ task: "plan", index: 0, prepared: 2 });
const histories = { enumerated, states: tasks };
const reached = (h: History) => [h.task];
const path = [0, 1, 2];
const phase = (position: string, index: number) => ({
  positionPhaseId: position + index,
  name: position + " phase " + index,
  order: 2 * index + 1,
  type: "technical",
});

// Three applications in B, one in A. The second position also tests isolation.
// Two candidates share a task. The third is closed and must generate no work.
function applications(h: History) {
  return ["B", "A", "B", "B"].map((positionId, i) => {
    const task = i === 3 ? "decided" : h.task === "mixed" ? (i === 2 ? "triage" : "plan") : h.task;
    const final = task === "final" || task === "decided";
    const index = task === "between" ? 0 : final ? 2 : task === "triage" || task === "empty" ? -1 : h.index;
    const stage = task === "triage" ? "triage" : task === "decided" ? "hired" : "in_phases";
    const status =
      final || task === "between"
        ? "advanced"
        : task === "stopped"
          ? "stopped"
          : task === "ready"
            ? "awaiting_decision"
            : task === "plan" || task === "pendingWithSession"
              ? "pending"
              : "session_planned";
    const session =
      task === "pendingWithSession"
        ? "scheduled"
        : task === "scheduled" || task === "completed" || task === "in_progress"
          ? task
          : null;
    const id = "a" + i;
    const row = {
      applicationId: id,
      candidateName: "Ada Neri" + i,
      positionId,
      ownerId: "owner" + positionId,
      positionTitle: "Dev " + positionId,
    };
    return {
      task,
      index,
      stage,
      status,
      session,
      row,
      id,
      candidateId: "c" + i,
      createdAt: [3, 1, 4, 2][i]!,
      scheduledAt: 20 - i,
      phaseId: id + "-" + index,
      phaseName: phase(positionId, index).name,
      doNotContact: i === 2,
    };
  });
}
function seed(h: History) {
  const apps = applications(h);
  const positions = ["B", "A", "C"];
  const prepared = positions.map((p) => p + h.prepared);
  memoryPrisma.load({
    position: positions.map((id) => ({
      id,
      title: "Dev " + id,
      ownerId: "owner" + id,
      status: "open",
      engagementType: "internal",
    })),
    user: ["ownerB", "ownerA", "ownerC", "panel", "second"].map((id) => ({ id, name: "Name " + id })),
    positionPhase: positions.flatMap((positionId) =>
      [1, 2, 0].map((i) => {
        const { positionPhaseId, ...fields } = phase(positionId, i);
        return { ...fields, id: positionPhaseId, positionId };
      }),
    ),
    phasePreparation: [...prepared, ...(h.index === 0 && h.prepared === 2 ? ["B0"] : [])].map((id) => ({
      id,
      positionPhaseId: id,
    })),
    phasePreparationItem: [...prepared, ...(h.index === 0 && h.prepared === 2 ? ["B0"] : [])].map((id) => ({
      id,
      preparationId: id,
      kind: "checklist",
    })),
    phasePreparationInterviewer: prepared.map((id) => ({ id, preparationId: id, userId: "panel" })),
    candidate: apps.map((a, i) => ({
      id: a.candidateId,
      firstName: "Ada",
      lastName: "Neri" + i,
      doNotContact: a.doNotContact,
      resumeUrl: "new.pdf",
    })),
    application: apps.map((a) => ({
      id: a.id,
      candidateId: a.candidateId,
      positionId: a.row.positionId,
      stage: a.stage,
      createdAt: new Date(a.createdAt),
      decision: a.task === "decided" ? "hired" : null,
      practicalInfo: null,
    })),
    applicationPhase: apps.flatMap((a) =>
      path
        .filter((i) => i <= a.index)
        .map((i) => ({
          id: a.id + "-" + i,
          applicationId: a.id,
          positionPhaseId: a.row.positionId + i,
          status: i === a.index ? a.status : "advanced",
        })),
    ),
    phaseSession: apps
      .filter((a) => a.session)
      .map((a) => ({
        id: "s" + a.id,
        applicationPhaseId: a.phaseId,
        status: a.session,
        scheduledAt: new Date(a.scheduledAt),
      })),
    sessionInterviewer: apps.filter((a) => a.session).map((a) => ({ id: a.id, sessionId: "s" + a.id, userId: "panel" })),
    exerciseAttempt: apps
      .filter((a) => a.session)
      .map((a) => ({
        id: "e" + a.id,
        phaseSessionId: "s" + a.id,
        exerciseId: "ex",
        status: a.session === "completed" ? "completed" : "pending",
        answers: a.session === "completed" ? { choice: 1, code: { code: "sort()" }, repo: "done" } : null,
      })),
    exercise: [{ id: "ex", title: "Exercise" }],
    // Listed out of order: the page follows the exercise's own order
    exerciseQuestion: ["repo", "code", "skipped", "choice"].map((questionId, i) => ({ id: "eq-" + questionId, exerciseId: "ex", questionId, order: 4 - i })),
    question: Object.entries({ choice: "multiple_choice", skipped: "open_question", code: "code_snippet", repo: "codebase" }).map(([id, type]) => ({
      id,
      type,
      question: "Question " + id,
      options: id === "choice" ? ["GET", "POST"] : [],
      language: type === "code_snippet" ? "python" : null,
      keywords: [],
    })),
    evaluation: [
      {
        id: "current",
        candidateId: "c0",
        positionId: "B",
        exerciseAttemptId: null,
        promptVersion: h.index === 0 ? null : "cv-v1:4d57e6f1125db68fc6f64d35028420da417a80e78cbfd65d838bb3632420ca81",
        createdAt: new Date(1),
      },
      {
        id: "stale",
        candidateId: "c0",
        positionId: "B",
        exerciseAttemptId: null,
        promptVersion: "old",
        createdAt: new Date(2),
      },
    ],
  });
}
type Observe = (key: string, value: unknown) => void;
const check = (law: string) => (_h: History, trace: readonly Observation[], expected: unknown) =>
  differs(law, law, trace[0]?.value, expected) ?? pass;
const calibration = (law: string) => [
  {
    name: (
      {
        actions: "missing card",
        detail: "interviewer learns stage",
        cache: "missing refresh tags",
        preparation: "missing phase",
      } as Record<string, string>
    )[law]!,
    law,
    history: { enumerated: enumerated.findIndex((h) => h.task === "scheduled") },
    corrupt: (trace: readonly Observation[]) =>
      trace.map((o) => {
        if (law === "actions") {
          const value = o.value as { cards: unknown[] };
          return { ...o, value: { ...value, cards: value.cards.slice(1) } };
        }
        const rows = o.value as object[];
        if (law === "detail")
          return { ...o, value: rows.map((r, i) => (i === rows.length - 2 ? { ...r, stage: "in_phases" } : r)) };
        return { ...o, value: law === "cache" ? [["minutes", []], rows[1]] : rows.slice(1) };
      }),
  },
];

oracleProperty({
  histories,
  reached,
  id: "reads/preparation",
  owns: ["lib/data/applications.ts#getActionCenterData"],
  law: {
    statement:
      "For every open application, suggest unprepared current and next phases once per position, starting with the first in triage.",
    authority,
    limits: "Two populated positions and one empty position, three phases with gaps in their order.",
  },
  model(h: History) {
    const needed = new Map<string, ReturnType<typeof applications>[number]["row"]>();
    for (const a of applications(h)) {
      const indices =
        a.task === "between"
          ? [1]
          : a.task === "triage"
            ? [0]
            : a.index < 0 || ["stopped", "advanced"].includes(a.status)
              ? []
              : [a.index, a.index + 1];
      for (const i of indices) if (path.includes(i) && i !== h.prepared) needed.set(a.row.positionId + i, a.row);
    }
    return [...needed.keys()].sort().map((positionPhaseId) => {
      const { positionId, ownerId, positionTitle } = needed.get(positionPhaseId)!;
      return {
        positionId,
        ownerId,
        positionTitle,
        positionPhaseId,
        phaseName: phase(positionId, Number(positionPhaseId[1])).name,
      };
    });
  },
  async driver(h: History, observe: Observe) {
    seed(h);
    try {
      // A stopped phase takes precedence over a later row left by a correction.
      if (h.task === "stopped" && h.index === 0) {
        const db = memoryPrisma.snapshot();
        db.applicationPhase!.unshift({ id: "later", applicationId: "a0", positionPhaseId: "B1", status: "pending" });
        memoryPrisma.load(db);
      }
      // Returning to triage leaves the historical progress behind.
      if (h.task === "triage" && h.index === 2) {
        const db = memoryPrisma.snapshot();
        db.applicationPhase!.push({ id: "old", applicationId: "a0", positionPhaseId: "B1", status: "pending" });
        memoryPrisma.load(db);
      }
      observe("prepare", (await getActionCenterData()).phasesToPrepare);
    } catch (e) {
      observe("prepare", String(e));
    }
  },
  check: check("preparation"),
  calibrations: calibration("preparation"),
});

oracleProperty({
  histories,
  reached,
  id: "reads/actions",
  owns: ["lib/data/applications.ts#getApplicationsByPosition", "lib/data/applications.ts#getActionCenterData"],
  law: {
    statement:
      "For every board card and action, preserve the correct candidate, owner, phase, session, status, dates and queue order. Offer a final decision only after the last path phase advances, with no decision recorded. An advanced phase has no further session work.",
    authority,
    limits: "Distinct dates. Ready, planning and decision queues are compared by application id.",
  },
  model(h: History) {
    const apps = applications(h);
    const cards = apps
      .filter((a) => a.row.positionId === "B")
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((a) => ({
        applicationId: a.id,
        candidateId: a.candidateId,
        candidateName: a.row.candidateName,
        createdAt: a.createdAt,
        doNotContact: a.doNotContact,
        stage: a.stage,
        currentPhase:
          a.index < 0 ? null : { applicationPhaseId: a.phaseId, positionPhaseId: "B" + a.index, status: a.status },
        finalPending: a.task === "final",
        ...(a.status === "advanced" ? { turn: a.task === "final" ? "decisione finale" : null } : {}),
      }));
    const byTask = (task: Task) => apps.filter((a) => a.task === task);
    const target = (a: (typeof apps)[number]) => ({ ...a.row, applicationPhaseId: a.phaseId, phaseName: a.phaseName });
    const interviews = apps.filter((a) => a.session).sort((a, b) => a.scheduledAt - b.scheduledAt);
    const session = (a: (typeof apps)[number]) => ({
      sessionId: "s" + a.id,
      applicationId: a.id,
      candidateName: a.row.candidateName,
      positionTitle: a.row.positionTitle,
      phaseName: a.phaseName,
      scheduledAt: a.scheduledAt,
    });
    return {
      cards,
      recent: h.task === "scheduled" ? ["second"] : undefined,
      repeated: h.task === "final" ? { queue: ["a1", "a2"], board: false, turn: null, page: false } : undefined,
      triage: byTask("triage")
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((a) => ({ ...a.row, createdAt: a.createdAt })),
      ready: byTask("ready").map(target),
      without: byTask("plan").map((a) => ({ ...target(a), isPrepared: a.index === h.prepared })),
      final: byTask("final").map((a) => a.row),
      upcoming: interviews
        .filter((a) => a.session !== "completed")
        .map((a) => ({ ...session(a), status: a.session, interviewerIds: ["panel"] })),
      feedback: interviews.filter((a) => a.session !== "scheduled").map((a) => ({ ...session(a), interviewerId: "panel" })),
    };
  },
  async driver(h: History, observe: Observe) {
    seed(h);
    try {
      const cards = await getApplicationsByPosition("B");
      const q = await getActionCenterData();
      const byId = (a: { applicationId: string }, b: { applicationId: string }) =>
        a.applicationId.localeCompare(b.applicationId);
      // An admin can restore a second active interview. The card names the
      // most recent panel. An existing decision must suppress another task
      // even when a data import left the stage open.
      const db = memoryPrisma.snapshot();
      let recent: string[] | undefined;
      let repeated;
      if (h.task === "scheduled") {
        db.phaseSession!.push({
          id: "later",
          applicationPhaseId: applications(h)[0]!.phaseId,
          scheduledAt: new Date(90),
          status: "scheduled",
        });
        db.sessionInterviewer!.push({ id: "extra", sessionId: "later", userId: "second" });
        memoryPrisma.load(db);
        recent = (await getApplicationsByPosition("B")).find((c) => c.applicationId === "a0")?.turn?.people.map((p) => p.id);
      }
      if (h.task === "final") {
        db.application!.find((a) => a.id === "a0")!.decision = "hired";
        memoryPrisma.load(db);
        const card = (await getApplicationsByPosition("B")).find((c) => c.applicationId === "a0");
        repeated = {
          queue: (await getActionCenterData()).finalDecisions.map((a) => a.applicationId).sort(),
          board: card?.finalPending,
          turn: card?.turn?.action ?? null,
          page: (await getFinalDecisionFor("a0", { actor: "owner", userId: "ownerB" }))?.canDecide,
        };
      }
      observe("actions", {
        recent,
        repeated,
        cards: cards.map(
          ({
            applicationId,
            candidateId,
            candidateName,
            createdAt,
            doNotContact,
            stage,
            currentPhase,
            finalPending,
            turn,
          }) => ({
            applicationId,
            candidateId,
            candidateName,
            createdAt: createdAt.getTime(),
            doNotContact,
            stage,
            currentPhase,
            finalPending,
            ...(currentPhase?.status === "advanced" ? { turn: turn?.action ?? null } : {}),
          }),
        ),
        triage: q.triage.map((r) => ({ ...r, createdAt: r.createdAt.getTime() })),
        ready: q.readyForDecision.sort(byId),
        without: q.withoutSession.sort(byId),
        final: q.finalDecisions.sort(byId),
        upcoming: q.upcomingSessions.map((r) => ({ ...r, scheduledAt: r.scheduledAt.getTime() })),
        feedback: q.feedbackToWrite.map((r) => ({ ...r, scheduledAt: r.scheduledAt.getTime() })),
      });
    } catch (e) {
      observe("actions", String(e));
    }
  },
  check: check("actions"),
  calibrations: [
    ...calibration("actions"),
    {
      name: "decision before the final phase",
      law: "actions",
      history: { enumerated: enumerated.findIndex((h) => h.task === "between") },
      corrupt: (trace) =>
        trace.map((o) => {
          const value = o.value as { cards: { applicationId: string }[] };
          return {
            ...o,
            value: {
              ...value,
              cards: value.cards.map((c) => (c.applicationId === "a0" ? { ...c, finalPending: true } : c)),
            },
          };
        }),
    },
  ],
});

const viewers = [
  { actor: "owner", userId: "ownerB" },
  { actor: "owner", userId: "ownerA" },
  { actor: "admin", userId: "admin" },
  { actor: "interviewer", userId: "panel" },
] as const;
oracleProperty({
  histories,
  reached,
  id: "reads/detail",
  owns: ["lib/data/applications.ts#getApplicationFor", "lib/data/applications.ts#getFinalDecisionFor"],
  law: {
    statement:
      "For every detail read, preserve role-visible phase, CV and decision data even when optional records are absent.",
    authority,
    limits:
      "The visibility oracle covers field-level feedback and economic redactions. Here the reasons, authors and practical info are absent.",
  },
  model(h: History) {
    const a = applications(h)[0]!;
    const detail = {
      reached: path.slice(0, a.index + 1).map((i) => [phase("B", i).name, i === a.index ? a.status : "advanced"]),
      future: path.slice(a.index + 1).map((i) => ({ ...phase("B", i), isPrepared: h.prepared === i })),
      evaluation: a.task === "triage" ? "current" : "stale",
      practical: null,
      decision: a.task === "decided" ? ["hired", null, null] : null,
      attempts: a.session
        ? [
            {
              id: "ea0",
              status: a.session === "completed" ? "completed" : "pending",
              answers:
                a.session === "completed"
                  ? [
                      { id: "choice", question: "Question choice", answer: "POST" },
                      { id: "code", question: "Question code", answer: "sort()", language: "python" },
                    ]
                  : [],
            },
          ]
        : [],
    };
    return viewers.flatMap<unknown>((v) =>
      v.actor === "interviewer"
        ? [
            a.session
              ? {
                  access: "interviewer",
                  id: "a0",
                  candidate: { id: "c0", firstName: "Ada", lastName: "Neri0", resumeUrl: "new.pdf" },
                  position: { id: "B", title: "Dev B", ownerId: "ownerB", ownerName: "Name ownerB" },
                  sessions: [{ id: "sa0", phaseName: a.phaseName, status: a.session, scheduledAt: a.scheduledAt }],
                }
              : null,
            null,
          ]
        : [detail, { ...detail, canDecide: a.task === "final" }],
    );
  },
  async driver(h: History, observe: Observe) {
    seed(h);
    try {
      const reads: unknown[] = [];
      for (const viewer of viewers) {
        for (const view of [await getApplicationFor("a0", viewer), await getFinalDecisionFor("a0", viewer)]) {
          if (!view) reads.push(null);
          else if (view.access === "interviewer")
            reads.push({ ...view, sessions: view.sessions.map((s) => ({ ...s, scheduledAt: s.scheduledAt.getTime() })) });
          else
            reads.push({
              ...("canDecide" in view ? { canDecide: view.canDecide } : {}),
              reached: view.phases.map((p) => [p.name, p.status]),
              future: view.futurePhases,
              evaluation: view.resumeEvaluation?.id,
              practical: view.practicalInfo,
              decision: view.decision ? [view.decision.outcome, view.decision.reason, view.decision.decidedByName] : null,
              attempts: view.phases.flatMap((p) => p.sessions.map((s) => s.exerciseAttempt)),
            });
        }
      }
      observe("detail", reads);
    } catch (e) {
      observe("detail", String(e));
    }
  },
  check: check("detail"),
  calibrations: calibration("detail"),
});

oracleProperty({
  id: "reads/cache",
  owns: ["lib/data/applications.ts#getApplicationsByPosition", "lib/data/applications.ts#getActionCenterData"],
  histories: ["A", "B"],
  law: {
    statement: "For every board and queue read declare the minutes lifetime and refresh tags for all dependencies.",
    authority,
    limits: "Cache declarations only, with Next.js mocked.",
  },
  model(position: string) {
    const shared = ["candidates", "positions", "application-phases", "phase-sessions", "session-feedbacks"];
    return [
      ["minutes", [...shared, "positions-" + position].sort()],
      ["minutes", [...shared, "position-phases", "phase-preparations"].sort()],
    ];
  },
  async driver(position: string, observe: Observe) {
    seed(enumerated[0]!);
    const capture = async (read: () => Promise<unknown>) => {
      const life = vi.mocked(cacheLife),
        tags = vi.mocked(cacheTag);
      life.mockClear();
      tags.mockClear();
      await read();
      return [life.mock.calls.flat().join(), tags.mock.calls.flat().sort()];
    };
    try {
      observe("cache", [await capture(() => getApplicationsByPosition(position)), await capture(getActionCenterData)]);
    } catch (e) {
      observe("cache", String(e));
    }
  },
  check: (_position: string, trace: readonly Observation[], expected: unknown) =>
    differs("cache", "cache", trace[0]?.value, expected) ?? pass,
  calibrations: calibration("cache").map((c) => ({ ...c, history: { enumerated: 0 } })),
});
