import { describe, expect, it, vi } from "vitest";
import { databaseOver } from "@/tests/mocks/memory-db";
import {
  HR_DEMO_CANDIDATE_IDS,
  HR_DEMO_POSITION_IDS,
  inspectHrDemoState,
  resetHrDemoScenario,
} from "@/lib/demo/hr-demo-scenario";

function makeCleanApplications(now: Date) {
  const future = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const past = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  return [
    { id: "hr-demo-app-sofia", stage: "triage", decision: null, phases: [] },
    {
      id: "hr-demo-app-pietro",
      stage: "in_phases",
      decision: null,
      phases: [{ id: "hr-demo-app-pietro-0", status: "pending", sessions: [] }],
    },
    {
      id: "hr-demo-app-marta",
      stage: "in_phases",
      decision: null,
      phases: [
        {
          id: "hr-demo-app-marta-1",
          status: "session_planned",
          sessions: [
            {
              id: "hr-demo-session-marta-1",
              status: "scheduled",
              scheduledAt: future,
              exerciseAttempt: null,
              feedbacks: [],
            },
          ],
        },
      ],
    },
    {
      id: "hr-demo-app-diego",
      stage: "in_phases",
      decision: null,
      phases: [
        {
          id: "hr-demo-app-diego-1",
          status: "session_planned",
          sessions: [
            {
              id: "hr-demo-session-diego-1",
              status: "completed",
              scheduledAt: past,
              exerciseAttempt: null,
              feedbacks: [{ status: "submitted" }, { status: "draft" }],
            },
          ],
        },
      ],
    },
    {
      id: "hr-demo-app-alice",
      stage: "in_phases",
      decision: null,
      phases: [
        { id: "hr-demo-app-alice-1", status: "awaiting_decision", sessions: [] },
      ],
    },
    { id: "hr-demo-app-alice-api", stage: "triage", decision: null, phases: [] },
    { id: "hr-demo-app-elisa", stage: "in_phases", decision: null, phases: [] },
    { id: "hr-demo-app-matteo", stage: "hired", decision: "hired", phases: [] },
    { id: "hr-demo-app-nora", stage: "in_phases", decision: null, phases: [] },
  ];
}

function makeCleanPositions() {
  return [
    { id: "hr-demo-backend", status: "open", phases: [] },
    { id: "hr-demo-integration", status: "open", phases: [] },
    { id: "hr-demo-evaluation", status: "open", phases: [] },
    {
      id: "hr-demo-frontend-draft",
      status: "draft",
      phases: [
        {
          id: "hr-demo-frontend-draft-0",
          _count: { exercises: 0 },
          preparation: { _count: { items: 2, interviewers: 1 } },
        },
        {
          id: "hr-demo-frontend-draft-1",
          _count: { exercises: 0 },
          preparation: null,
        },
      ],
    },
  ];
}

function makeInspectDb(overrides?: {
  positions?: Array<{
    id: string;
    status: string;
    phases?: Array<{
      id: string;
      _count?: { exercises: number };
      preparation?: { _count: { items: number; interviewers: number } } | null;
    }>;
  }>;
  applications?: ReturnType<typeof makeCleanApplications>;
  extraCandidates?: number;
  evaluations?: number;
}) {
  const now = new Date("2026-12-12T10:00:00Z");
  return {
    now,
    db: {
      position: {
        findMany: vi
          .fn()
          .mockResolvedValue(overrides?.positions ?? makeCleanPositions()),
      },
      application: {
        findMany: vi
          .fn()
          .mockResolvedValue(
            overrides?.applications ?? makeCleanApplications(now),
          ),
      },
      candidate: {
        count: vi.fn().mockResolvedValue(overrides?.extraCandidates ?? 0),
      },
      evaluation: {
        count: vi.fn().mockResolvedValue(overrides?.evaluations ?? 0),
      },
    },
  };
}

describe("inspectHrDemoState", () => {
  it("reports clean when all HR demo records match the initial state", async () => {
    const { db, now } = makeInspectDb();
    const health = await inspectHrDemoState(databaseOver(db), now);
    expect(health).toEqual({ state: "clean", reasons: [] });
  });

  it("keeps Sofia ready when only Marta’s example appointment has elapsed", async () => {
    const { db, now } = makeInspectDb();
    const later = new Date(now.getTime() + 30 * 86_400_000);
    const health = await inspectHrDemoState(databaseOver(db), later);
    expect(health.state).toBe("clean");
    expect(health.notice).toContain("Marta Neri");
  });

  it("reports missing when one or both demo positions do not exist", async () => {
    const { db, now } = makeInspectDb({
      positions: [{ id: "hr-demo-backend", status: "open" }],
    });
    const health = await inspectHrDemoState(databaseOver(db), now);
    expect(health.state).toBe("missing");
    expect(health.reasons.length).toBeGreaterThan(0);
  });

  it("reports dirty with concrete reasons when previous demo changes remain", async () => {
    const now = new Date("2026-12-12T10:00:00Z");
    const apps = makeCleanApplications(now);
    // Simulate a previous demo run: Sofia triaged, Marta session in the past, extra public submission, and an AI evaluation.
    apps[0].stage = "in_phases";
    apps[2].phases[0].sessions[0].scheduledAt = new Date("2026-12-10T10:00:00Z");
    apps.push({
      id: "extra-public-app",
      stage: "triage",
      decision: null,
      phases: [],
    });

    const { db } = makeInspectDb({ applications: apps, evaluations: 1 });
    const health = await inspectHrDemoState(databaseOver(db), now);

    expect(health.state).toBe("dirty");
    expect(health.reasons).toEqual(
      expect.arrayContaining([
        expect.stringContaining("1 candidatura aggiuntiva"),
        expect.stringContaining("1 valutazione AI"),
        expect.stringContaining("Sofia Riva"),
        expect.stringContaining("Marta Neri"),
      ]),
    );
  });
});

describe("resetHrDemoScenario", () => {
  it("scopes deletions strictly to HR demo records and preserves the demo CVs' existing resumeUrls", async () => {
    const tx = {
      exerciseQuestion: {
        findMany: vi.fn().mockResolvedValue([{ questionId: "q-demo-old" }]),
      },
      candidate: {
        findMany: vi
          .fn()
          .mockResolvedValue([{ id: "hr-demo-sofia" }, { id: "extra-cand" }]),
        deleteMany: vi.fn().mockResolvedValue({ count: 2 }),
        create: vi.fn().mockResolvedValue({}),
      },
      evaluation: {
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      position: {
        deleteMany: vi.fn().mockResolvedValue({ count: 3 }),
        create: vi.fn().mockResolvedValue({}),
      },
      positionPhase: {
        create: vi.fn().mockResolvedValue({}),
      },
      exercise: {
        create: vi.fn().mockResolvedValue({}),
      },
      application: {
        create: vi.fn().mockResolvedValue({}),
      },
      applicationPhase: {
        create: vi.fn().mockResolvedValue({}),
      },
      phaseSession: {
        create: vi.fn().mockResolvedValue({}),
      },
      sessionFeedback: {
        create: vi.fn().mockResolvedValue({}),
      },
      question: {
        create: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    const db = {
      user: {
        findFirst: vi
          .fn()
          .mockImplementation(({ where }: { where: { email: string } }) =>
            Promise.resolve({ id: `uid-${where.email}` }),
          ),
      },
      candidate: {
        findUnique: vi
          .fn()
          .mockImplementation(({ where }: { where: { id: string } }) =>
            Promise.resolve({
              resumeUrl: `https://r2.example/${where.id}.pdf`,
            }),
          ),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    };

    const summary = await resetHrDemoScenario(databaseOver(db), {
      now: new Date("2026-12-12T10:00:00Z"),
    });

    expect(summary).toEqual({
      ownerId: "uid-anna.conti@example.com",
      positions: 4,
      candidates: 8,
      applications: 9,
      removedPositions: 3,
      removedCandidates: 2,
      hasSofiaResume: true,
    });

    // Positions deletion is strictly scoped to HR_DEMO_POSITION_IDS.
    expect(tx.position.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [...HR_DEMO_POSITION_IDS] } },
    });

    // Candidate lookup explicitly protects candidates linked to any non-demo position.
    expect(tx.candidate.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          applications: {
            none: { positionId: { notIn: [...HR_DEMO_POSITION_IDS] } },
          },
        }),
      }),
    );

    // Every demo candidate is re-created with its preserved R2 resumeUrl.
    for (const id of HR_DEMO_CANDIDATE_IDS) {
      expect(tx.candidate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id,
            resumeUrl: `https://r2.example/${id}.pdf`,
          }),
        }),
      );
    }
  });
});
