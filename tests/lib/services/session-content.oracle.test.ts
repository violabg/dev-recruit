/**
 * A shared phase and one interview have separate questions. The panel
 * gets them in order, even when the exercise has no codebase or no result.
 *
 * ```ts
 * getSessionPreparationFor("s", panel) // → shared items and personal questions
 * getSessionLive("s", panel) // → also the candidate's attempt; its evaluation once the member sent their feedback
 * getSessionLive("s", outsider) // → null
 * ```
 *
 * Model the records by their intended audience. Insert them out of order.
 *
 * The preparation is cached, so it also names the rows it depends on:
 *
 * ```ts
 * getSessionPreparation("s") // → refreshed by the session, its candidate, its position, its exercise
 * getSessionPreparation("ghost") // → refreshed by any change to the sessions
 * ```
 *
 * Removing a question changes the exercise alone, so a preparation that
 * names only its position keeps counting the question. A missing session
 * names no candidate or position, yet the undo of a correction can bring it
 * back: only the whole collection covers it. The driver records the tags
 * the read declares, the model names them from the rows of the history.
 * Next.js, which expires the entries, is mocked.
 */
import { differs, oracleProperty, pass, type Observation } from "@tanstack/oracles";
import { cacheTag } from "next/cache";
import { vi } from "vitest";
import { getSessionLive, getSessionPreparation, getSessionPreparationFor } from "@/lib/data/sessions";
import { memoryPrisma } from "../../mocks/memory-prisma";
vi.mock("@/lib/prisma", async () => ({ default: (await import("../../mocks/memory-prisma")).memoryPrisma.client }));
const checklist = [
  { id: "check", text: "Check", order: 1 },
  { id: "verify", text: "Verify", order: 4 },
];
const questions = [
  { id: "shared", text: "Explain", order: 2 },
  { id: "shared2", text: "Describe", order: 3 },
];
const personalizedQuestions = [
  { id: "custom", text: "CV question", order: 1, origin: "cv", sourceRef: "project" },
  { id: "custom2", text: "Follow up", order: 2, origin: "manual", sourceRef: null },
];
const code = {
  repositoryUrl: "repo",
  archiveUrl: "archive",
  archiveName: "code",
  archiveSize: 44,
  timeLimit: 12,
  keywords: ["ts"],
};
const optional = {
  explanation: undefined,
  correctAnswer: undefined,
  sampleAnswer: undefined,
  codeSnippet: undefined,
  sampleSolution: undefined,
  language: undefined,
  repositoryUrl: undefined,
  archiveUrl: undefined,
  archiveName: undefined,
  archiveSize: undefined,
  timeLimit: undefined,
  isFavorite: undefined,
};
const plain = { dbId: "q", type: "open_question", question: "Example", keywords: [], options: [] };
const repo = { dbId: "repo", type: "codebase", question: "Build", options: [], ...code };
const actors = [
  { actor: "interviewer", userId: "panel" },
  { actor: "interviewer", userId: "other" },
  { actor: "owner", userId: "owner" },
  { actor: "admin", userId: "admin" },
] as const;
const histories = ["scored", "legacy", "ordinary", "unstarted", "absent"].flatMap((kind) =>
  actors.flatMap((viewer) => [false, true].map((sent) => ({ kind, viewer, sent }))),
);
type History = (typeof histories)[number];
/** `sent`: the panel member already sent their feedback */
function seed(kind: string, sent = false) {
  const exercise = kind !== "absent";
  const attempt = exercise && kind !== "unstarted";
  const rows = kind === "ordinary" ? [plain] : [plain, repo];
  memoryPrisma.load({
    user: ["owner", "panel"].map((id) => ({ id, name: id })),
    position: [{ id: "p", title: "Dev", ownerId: "owner" }],
    positionPhase: [{ id: "f", positionId: "p", order: 1, name: "Tech" }],
    candidate: [{ id: "c", firstName: "Ada", lastName: "Neri" }],
    application: [{ id: "a", candidateId: "c", positionId: "p", stage: "in_phases" }],
    applicationPhase: [{ id: "ap", applicationId: "a", positionPhaseId: "f", status: "session_planned" }],
    phaseSession: [{ id: "s", applicationPhaseId: "ap", status: "completed", scheduledAt: new Date(1) }],
    sessionInterviewer: [{ sessionId: "s", userId: "panel" }],
    sessionFeedback: [{ id: "fb", sessionId: "s", interviewerId: "panel", status: sent ? "submitted" : "draft", submittedAt: sent ? new Date(2) : null }],
    phasePreparation: [{ id: "pr", positionPhaseId: "f" }],
    phasePreparationItem: [
      ...questions.map((q) => ({ ...q, kind: "question" })),
      ...checklist.map((q) => ({ ...q, kind: "checklist" })),
    ]
      .reverse()
      .map((q) => ({ ...q, preparationId: "pr" })),
    sessionPreparationItem: [...personalizedQuestions]
      .reverse()
      .map((q) => ({ ...q, sessionId: "s" }))
      .concat([{ ...personalizedQuestions[0]!, id: "foreign", sessionId: "elsewhere" }]),
    exercise: exercise ? [{ id: "ex", positionPhaseId: "f", title: "Test", timeLimit: 20 }] : [],
    exerciseQuestion: rows.map((q, order) => ({ exerciseId: "ex", questionId: q.dbId, order })).reverse(),
    question: rows.map(({ dbId, ...q }) => ({ ...q, id: dbId })),
    exerciseAttempt: attempt
      ? [
          {
            id: "att",
            exerciseId: "ex",
            phaseSessionId: "s",
            answers: kind === "ordinary" ? null : { q: "ok" },
            status: "completed",
            token: "example",
            codebaseStartedAt: kind === "scored" ? new Date(42) : null,
          },
        ]
      : [],
    evaluation:
      kind === "scored" || kind === "legacy"
        ? [
            {
              id: "ev",
              exerciseAttemptId: "att",
              exerciseScore: 70,
              answerEvaluations: kind === "legacy" ? null : { q: { score: 7 } },
              evaluation: "Good",
            },
          ]
        : [],
  });
}
oracleProperty({
  id: "session/content",
  histories,
  owns: ["lib/data/sessions.ts#getSessionPreparationFor", "lib/data/sessions.ts#getSessionLive"],
  law: {
    statement:
      "For every authorized session read preserve ordered checklist, shared and candidate-specific questions with origin, exercise and codebase details. Only live reads include the attempt, the answers and, when present, the evaluation, which a panel member reads only after sending their own feedback. Unauthorized viewers receive nothing.",
    authority: "Paolo Bernardini (GitHub violabg), 2026-12-13, session read decision and SessionLiveView; 2026-12-23: the evaluation is hidden from a panel member until they send their feedback.",
    limits: "One panel and one exercise. Feedback visibility has a separate oracle.",
  },
  model({ kind, viewer, sent }: History) {
    if (viewer.userId === "other") return [null, null];
    const simple = kind === "ordinary";
    const prep = {
      questions,
      checklist,
      personalizedQuestions,
      exercise:
        kind === "absent"
          ? null
          : {
              exerciseId: "ex",
              title: "Test",
              timeLimit: 20,
              questionCount: simple ? 1 : 2,
              regularQuestionCount: 1,
              codebase: simple ? null : { title: "Build", ...code },
            },
    };
    const exerciseAttempt =
      kind === "absent" || kind === "unstarted"
        ? null
        : {
            id: "att",
            token: "example",
            status: "completed",
            codebaseStartedAt: kind === "scored" ? 42 : null,
            answers: simple ? null : { q: "ok" },
            questions: (simple ? [plain] : [plain, repo]).map((q) => ({ ...optional, ...q })),
            evaluation: simple || (viewer.userId === "panel" && !sent)
              ? null
              : { exerciseScore: 70, answerEvaluations: kind === "legacy" ? null : { q: { score: 7 } }, evaluation: "Good" },
          };
    return [prep, { ...prep, exerciseAttempt }];
  },
  async driver({ kind, viewer, sent }: History, observe: (k: string, v: unknown) => void) {
    seed(kind, sent);
    try {
      const views = [await getSessionPreparationFor("s", viewer), await getSessionLive("s", viewer)];
      observe(
        "session",
        views.map((v) => {
          if (!v) return null;
          const { checklist, questions, personalizedQuestions, exercise } = v;
          const prep = { checklist, questions, personalizedQuestions, exercise };
          if (!("exerciseAttempt" in v)) return prep;
          const a = (v as NonNullable<Awaited<ReturnType<typeof getSessionLive>>>).exerciseAttempt;
          return {
            ...prep,
            exerciseAttempt:
              a === null
                ? null
                : { ...a, codebaseStartedAt: a.codebaseStartedAt === null ? null : a.codebaseStartedAt.getTime() },
          };
        }),
      );
    } catch (e) {
      observe("session", String(e));
    }
  },
  check: (_h: History, t: readonly Observation[], expected: unknown) =>
    differs("session", "content", t[0]?.value, expected) ?? pass,
  calibrations: [
    {
      name: "CV questions mixed with shared ones",
      law: "content",
      history: { enumerated: 0 },
      corrupt: (trace) =>
        trace.map((o) => ({ ...o, value: (o.value as object[]).map((v) => ({ ...v, questions: personalizedQuestions })) })),
    },
  ],
});

/** Every kind of exercise, and a session that does not exist */
const reads = ["scored", "legacy", "ordinary", "unstarted", "absent"].flatMap((kind) =>
  ["s", "ghost"].map((session) => ({ kind, session })),
);
type CachedRead = (typeof reads)[number];
const PREPARATION_CACHE_LAW = "preparation cache";
oracleProperty({
  id: "session/preparation-cache",
  histories: reads,
  owns: ["lib/data/sessions.ts#getSessionPreparation"],
  law: {
    statement:
      "For every session, the preparation declares as dependencies the session, the candidate, the position and, when there is one, the exercise. When the session does not exist, it declares the collection of the sessions.",
    authority: "Decision by Paolo Bernardini (GitHub violabg), 2026-12-19: the statement above.",
    limits: "Cache declarations only, with Next.js mocked. A missing session may also declare its own id.",
  },
  model: ({ kind, session }: CachedRead) =>
    session === "ghost"
      ? ["phase-sessions"]
      : ["candidate-c", "phase-session-s", "positions-p", ...(kind === "absent" ? [] : ["exercise-ex"])].sort(),
  async driver({ kind, session }: CachedRead, observe: (k: string, v: unknown) => void) {
    seed(kind);
    vi.mocked(cacheTag).mockClear();
    try {
      await getSessionPreparation(session);
      observe("tags", vi.mocked(cacheTag).mock.calls.flat().sort());
    } catch (e) {
      observe("tags", String(e));
    }
  },
  check({ session }: CachedRead, t: readonly Observation[], expected: unknown) {
    const tags = t[0]?.value;
    // The own id of a missing session is allowed, not owed
    const judged = session === "ghost" && Array.isArray(tags) ? tags.filter((tag) => tag !== "phase-session-ghost") : tags;
    return differs("tags", PREPARATION_CACHE_LAW, judged, expected) ?? pass;
  },
  calibrations: [
    {
      name: "a preparation that ignores its exercise",
      law: PREPARATION_CACHE_LAW,
      history: { enumerated: 0 },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: (o.value as string[]).filter((tag) => tag !== "exercise-ex") })),
    },
    {
      name: "a missing session that declares only its own id",
      law: PREPARATION_CACHE_LAW,
      history: { enumerated: 1 },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: ["phase-session-ghost"] })),
    },
  ],
});
