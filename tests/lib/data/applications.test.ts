import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  application: { findMany: vi.fn() },
  applicationPhase: { findMany: vi.fn() },
  position: { findMany: vi.fn() },
  phaseSession: { findMany: vi.fn() },
  positionPhase: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import {
  getActionCenterData,
  getActionCenterForUser,
  getOwnerWaitingForFeedback,
  getCandidateApplicationPositionIds,
  getInterviewerPhasesToPrepare,
  getRecentApplicationIds,
  waitingApplicationIds,
} from "@/lib/data/applications";

const candidate = { firstName: "Elena", lastName: "Ricci" };
const position = { ownerId: "user-owner", title: "Backend" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getActionCenterData", () => {
  it("builds the queues from the open work", async () => {
    // triage
    prismaMock.application.findMany
      .mockResolvedValueOnce([
        {
          id: "app-triage",
          positionId: "pos-1",
          createdAt: new Date("2026-11-10T10:00:00.000Z"),
          candidate,
          position,
        },
      ])
      // open applications (step-before rule)
      .mockResolvedValueOnce([
        {
          positionId: "pos-1",
          stage: "triage",
          phases: [],
        },
        {
          positionId: "pos-2",
          stage: "in_phases",
          phases: [
            { status: "advanced", positionPhase: { order: 0 } },
          ],
        },
      ])
      // final decision candidates
      .mockResolvedValueOnce([
        {
          id: "app-final",
          positionId: "pos-1",
          candidate,
          position: {
            ownerId: "user-owner",
            title: "Backend",
            phases: [
              { id: "phase-1", order: 0 },
              { id: "phase-2", order: 1 },
            ],
          },
          phases: [
            { positionPhaseId: "phase-1", status: "advanced" },
            { positionPhaseId: "phase-2", status: "advanced" },
          ],
        },
        {
          id: "app-not-final",
          positionId: "pos-1",
          candidate,
          position: {
            ownerId: "user-owner",
            title: "Backend",
            phases: [
              { id: "phase-1", order: 0 },
              { id: "phase-2", order: 1 },
            ],
          },
          phases: [{ positionPhaseId: "phase-1", status: "advanced" }],
        },
      ]);

    // ready phases
    prismaMock.applicationPhase.findMany
      .mockResolvedValueOnce([
        {
          id: "ap-ready",
          application: { id: "app-1", positionId: "pos-1", candidate, position },
          positionPhase: { name: "Tecnico" },
        },
      ])
      // phases without a session
      .mockResolvedValueOnce([
        {
          id: "ap-without",
          application: { id: "app-2", positionId: "pos-1", candidate, position },
          positionPhase: {
            name: "Conoscitivo",
            preparation: { _count: { items: 0 } },
          },
        },
      ]);

    // positions and their phases: pos-1 first phase unprepared, pos-2 second unprepared
    prismaMock.position.findMany.mockResolvedValue([
      {
        id: "pos-1",
        title: "Backend",
        ownerId: "user-owner",
        phases: [
          {
            id: "phase-1",
            name: "Conoscitivo",
            order: 0,
            preparation: { _count: { items: 0 } },
          },
          {
            id: "phase-2",
            name: "Tecnico",
            order: 1,
            preparation: { _count: { items: 2 } },
          },
        ],
      },
      {
        id: "pos-2",
        title: "DevOps",
        ownerId: "user-owner",
        phases: [
          {
            id: "phase-a",
            name: "Tecnico",
            order: 0,
            preparation: { _count: { items: 1 } },
          },
          {
            id: "phase-b",
            name: "Finale",
            order: 1,
            preparation: { _count: { items: 0 } },
          },
        ],
      },
    ]);

    // sessions: upcoming and completed
    prismaMock.phaseSession.findMany
      .mockResolvedValueOnce([
        {
          id: "sess-1",
          status: "scheduled",
          scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
          interviewers: [{ userId: "user-1" }],
          applicationPhase: {
            positionPhase: { name: "Tecnico" },
            application: { candidate, position: { title: "Backend" } },
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "sess-1",
          scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
          interviewers: [{ userId: "user-1" }, { userId: "user-2" }],
          feedbacks: [{ interviewerId: "user-1", status: "submitted" }],
          applicationPhase: {
            positionPhase: { name: "Tecnico" },
            application: { candidate, position: { title: "Backend" } },
          },
        },
      ]);

    const data = await getActionCenterData();

    expect(data.triage).toEqual([
      {
        applicationId: "app-triage",
        positionId: "pos-1",
        ownerId: "user-owner",
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        createdAt: new Date("2026-11-10T10:00:00.000Z"),
      },
    ]);
    expect(data.readyForDecision[0]).toMatchObject({
      applicationId: "app-1",
      applicationPhaseId: "ap-ready",
      phaseName: "Tecnico",
    });
    expect(data.withoutSession[0]).toMatchObject({
      applicationId: "app-2",
      isPrepared: false,
    });

    // pos-1 phase 1 has a triage application; pos-2 phase 2 follows an advanced phase
    expect(data.phasesToPrepare.map((row) => row.positionPhaseId)).toEqual([
      "phase-1",
      "phase-b",
    ]);

    expect(data.finalDecisions.map((row) => row.applicationId)).toEqual([
      "app-final",
    ]);

    expect(data.upcomingSessions).toEqual([
      {
        sessionId: "sess-1",
        interviewerIds: ["user-1"],
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        phaseName: "Tecnico",
        scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
        status: "scheduled",
      },
    ]);

    // user-1 submitted, user-2 has not
    expect(data.feedbackToWrite).toEqual([
      {
        sessionId: "sess-1",
        interviewerId: "user-2",
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        phaseName: "Tecnico",
        scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
      },
    ]);
  });

  it("does not propose a phase whose previous one is stopped", async () => {
    prismaMock.application.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          positionId: "pos-1",
          stage: "in_phases",
          phases: [
            { status: "stopped", positionPhase: { order: 0 } },
            { status: "pending", positionPhase: { order: 1 } },
          ],
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.applicationPhase.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.position.findMany.mockResolvedValue([
      {
        id: "pos-1",
        title: "Backend",
        ownerId: "user-owner",
        phases: [
          {
            id: "phase-1",
            name: "Conoscitivo",
            order: 0,
            preparation: { _count: { items: 1 } },
          },
          {
            id: "phase-2",
            name: "Tecnico",
            order: 1,
            preparation: { _count: { items: 0 } },
          },
        ],
      },
    ]);
    prismaMock.phaseSession.findMany.mockResolvedValue([]).mockResolvedValue([]);

    const data = await getActionCenterData();

    expect(data.phasesToPrepare).toEqual([]);
  });

  it("keeps an unprepared phase when a candidate is already inside it", async () => {
    prismaMock.application.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          positionId: "pos-1",
          stage: "in_phases",
          phases: [
            {
              positionPhaseId: "phase-1",
              status: "pending",
              positionPhase: { order: 1 },
            },
          ],
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.applicationPhase.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.position.findMany.mockResolvedValue([
      {
        id: "pos-1",
        title: "Backend",
        ownerId: "user-owner",
        phases: [
          {
            id: "phase-1",
            name: "Conoscitivo",
            order: 1,
            preparation: null,
          },
        ],
      },
    ]);
    prismaMock.phaseSession.findMany.mockResolvedValue([]).mockResolvedValue([]);

    const data = await getActionCenterData();

    expect(data.phasesToPrepare).toEqual([
      {
        positionId: "pos-1",
        positionPhaseId: "phase-1",
        ownerId: "user-owner",
        positionTitle: "Backend",
        phaseName: "Conoscitivo",
      },
    ]);
  });

  it("matches the next unprepared phase even with an order gap after deletion", async () => {
    prismaMock.application.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          positionId: "pos-1",
          stage: "in_phases",
          phases: [
            {
              positionPhaseId: "phase-1",
              status: "session_planned",
              positionPhase: { order: 1 },
            },
          ],
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.applicationPhase.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.position.findMany.mockResolvedValue([
      {
        id: "pos-1",
        title: "Backend",
        ownerId: "user-owner",
        phases: [
          {
            id: "phase-1",
            name: "Conoscitivo",
            order: 1,
            preparation: { _count: { items: 1, interviewers: 1 } },
          },
          {
            id: "phase-3",
            name: "Finale",
            order: 3,
            preparation: null,
          },
        ],
      },
    ]);
    prismaMock.phaseSession.findMany.mockResolvedValue([]).mockResolvedValue([]);

    const data = await getActionCenterData();

    expect(data.phasesToPrepare).toEqual([
      {
        positionId: "pos-1",
        positionPhaseId: "phase-3",
        ownerId: "user-owner",
        positionTitle: "Backend",
        phaseName: "Finale",
      },
    ]);
  });
});

describe("getActionCenterForUser", () => {
  const baseData = {
    triage: [
      {
        applicationId: "app-1",
        positionId: "pos-1",
        ownerId: "user-owner",
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        createdAt: new Date(),
      },
      {
        applicationId: "app-2",
        positionId: "pos-2",
        ownerId: "someone-else",
        candidateName: "Altro",
        positionTitle: "DevOps",
        createdAt: new Date(),
      },
    ],
    readyForDecision: [],
    withoutSession: [],
    phasesToPrepare: [],
    finalDecisions: [],
    upcomingSessions: [
      {
        sessionId: "sess-today",
        interviewerIds: ["user-owner"],
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        phaseName: "Tecnico",
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        status: "scheduled" as const,
      },
      {
        sessionId: "sess-far",
        interviewerIds: ["user-owner"],
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        phaseName: "Tecnico",
        scheduledAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: "scheduled" as const,
      },
    ],
    feedbackToWrite: [
      {
        sessionId: "sess-1",
        interviewerId: "user-owner",
        candidateName: "Elena Ricci",
        positionTitle: "Backend",
        phaseName: "Tecnico",
        scheduledAt: new Date(),
      },
      {
        sessionId: "sess-2",
        interviewerId: "someone-else",
        candidateName: "Altro",
        positionTitle: "Backend",
        phaseName: "Tecnico",
        scheduledAt: new Date(),
      },
    ],
  };

  beforeEach(() => {
    prismaMock.application.findMany
      .mockResolvedValueOnce([
        {
          id: "app-1",
          positionId: "pos-1",
          createdAt: new Date("2026-11-10T10:00:00.000Z"),
          candidate: { firstName: "Elena", lastName: "Ricci" },
          position: { ownerId: "user-owner", title: "Backend" },
        },
        {
          id: "app-2",
          positionId: "pos-2",
          createdAt: new Date("2026-11-11T10:00:00.000Z"),
          candidate: { firstName: "Altro", lastName: "Utente" },
          position: { ownerId: "someone-else", title: "DevOps" },
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.applicationPhase.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prismaMock.position.findMany.mockResolvedValue([]);
    prismaMock.positionPhase.findMany.mockResolvedValue([]);
    prismaMock.phaseSession.findMany
      .mockResolvedValueOnce([
        {
          id: "sess-today",
          status: "scheduled",
          scheduledAt: baseData.upcomingSessions[0].scheduledAt,
          interviewers: [{ userId: "user-owner" }],
          applicationPhase: {
            positionPhase: { name: "Tecnico" },
            application: {
              candidate: { firstName: "Elena", lastName: "Ricci" },
              position: { title: "Backend" },
            },
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "sess-1",
          scheduledAt: new Date("2026-11-18T10:00:00.000Z"),
          interviewers: [{ userId: "user-owner" }, { userId: "user-2" }],
          feedbacks: [],
          applicationPhase: {
            positionPhase: { name: "Tecnico" },
            application: {
              candidate: { firstName: "Elena", lastName: "Ricci" },
              position: { title: "Backend" },
            },
          },
        },
      ]);
  });

  it("filters the owner queues to the owned positions", async () => {
    const result = await getActionCenterForUser(
      { id: "user-owner", actor: "owner" },
      { now: new Date() },
    );

    expect(result.actor).toBe("owner");
    expect(result.data.triage.map((row) => row.applicationId)).toEqual([
      "app-1",
    ]);
  });

  it("gives an interviewer his sessions, feedbacks and phases to prepare", async () => {
    prismaMock.positionPhase.findMany.mockResolvedValue([
      {
        id: "phase-1",
        name: "Tecnico",
        position: { id: "pos-1", title: "Backend", ownerId: "user-owner" },
        preparation: { _count: { items: 0, interviewers: 1 } },
      },
    ]);

    const result = await getActionCenterForUser(
      { id: "user-owner", actor: "interviewer" },
      { now: new Date() },
    );

    expect(prismaMock.positionPhase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          position: { status: { not: "closed" } },
          OR: [
            {
              preparation: {
                interviewers: { some: { userId: "user-owner" } },
              },
            },
            {
              applicationPhases: {
                some: {
                  sessions: {
                    some: {
                      status: { in: ["scheduled", "in_progress"] },
                      interviewers: { some: { userId: "user-owner" } },
                    },
                  },
                },
              },
            },
          ],
        },
      }),
    );
    expect(result.data.triage).toEqual([]);
    expect(result.data.finalDecisions).toEqual([]);
    expect(result.data.upcomingSessions).toHaveLength(1);
    expect(result.data.feedbackToWrite.map((row) => row.interviewerId)).toEqual([
      "user-owner",
    ]);
    expect(result.data.phasesToPrepare).toEqual([
      {
        positionId: "pos-1",
        positionPhaseId: "phase-1",
        ownerId: "user-owner",
        positionTitle: "Backend",
        phaseName: "Tecnico",
      },
    ]);
  });

  it("keeps all pending sessions in the viewer's panel, in-progress first then soonest first", async () => {
    prismaMock.phaseSession.findMany.mockReset();
    prismaMock.phaseSession.findMany
      .mockResolvedValueOnce([
        {
          id: "sess-far",
          status: "scheduled",
          scheduledAt: baseData.upcomingSessions[1].scheduledAt,
          interviewers: [{ userId: "user-owner" }],
          applicationPhase: {
            positionPhase: { name: "Tecnico" },
            application: {
              candidate: { firstName: "Elena", lastName: "Ricci" },
              position: { title: "Backend" },
            },
          },
        },
        {
          id: "sess-today",
          status: "scheduled",
          scheduledAt: baseData.upcomingSessions[0].scheduledAt,
          interviewers: [{ userId: "user-owner" }],
          applicationPhase: {
            positionPhase: { name: "Tecnico" },
            application: {
              candidate: { firstName: "Elena", lastName: "Ricci" },
              position: { title: "Backend" },
            },
          },
        },
        {
          id: "sess-live",
          status: "in_progress",
          scheduledAt: baseData.upcomingSessions[1].scheduledAt,
          interviewers: [{ userId: "user-owner" }],
          applicationPhase: {
            positionPhase: { name: "Tecnico" },
            application: {
              candidate: { firstName: "Elena", lastName: "Ricci" },
              position: { title: "Backend" },
            },
          },
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await getActionCenterForUser(
      { id: "user-owner", actor: "owner" },
      { now: new Date() },
    );
    expect(result.data.upcomingSessions.map((row) => row.sessionId)).toEqual([
      "sess-live",
      "sess-today",
      "sess-far",
    ]);
  });
});

describe("waitingApplicationIds", () => {
  it("collects the applications of the owner and interviewer queues", () => {
    const ids = waitingApplicationIds({
      actor: "owner",
      data: {
        triage: [{ applicationId: "a" } as never],
        readyForDecision: [{ applicationId: "b" } as never],
        withoutSession: [{ applicationId: "c" } as never],
        phasesToPrepare: [],
        finalDecisions: [{ applicationId: "d" } as never],
        waitingForFeedback: [{ applicationId: "blocked" } as never],
        upcomingSessions: [{ applicationId: "e" } as never],
        feedbackToWrite: [{ applicationId: "f" } as never],
      },
    });
    expect([...ids].sort()).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});

describe("getOwnerWaitingForFeedback", () => {
  it("lists completed sessions missing a colleague's feedback and skips sessions blocked only by the owner or already complete", async () => {
    prismaMock.phaseSession.findMany.mockResolvedValue([
      {
        id: "sess-blocked",
        scheduledAt: new Date("2026-12-12T10:00:00.000Z"),
        endedAt: new Date("2026-12-12T11:00:00.000Z"),
        interviewers: [
          { userId: "u-marco", user: { name: "Marco Rossi" } },
          { userId: "u-luca", user: { name: "Luca Ferri" } },
        ],
        feedbacks: [{ interviewerId: "u-marco", status: "submitted" }],
        applicationPhase: {
          applicationId: "app-sofia",
          positionPhase: { name: "Prova tecnica" },
          application: {
            positionId: "pos-1",
            candidate: { firstName: "Sofia", lastName: "Riva" },
            position: { ownerId: "user-owner", title: "Backend" },
          },
        },
      },
      {
        id: "sess-only-owner",
        scheduledAt: new Date("2026-12-12T10:00:00.000Z"),
        endedAt: new Date("2026-12-12T11:00:00.000Z"),
        interviewers: [{ userId: "user-owner", user: { name: "Anna Conti" } }],
        feedbacks: [],
        applicationPhase: {
          applicationId: "app-owner-self",
          positionPhase: { name: "Conoscitivo" },
          application: {
            positionId: "pos-1",
            candidate: { firstName: "Pietro", lastName: "Villa" },
            position: { ownerId: "user-owner", title: "Backend" },
          },
        },
      },
      {
        id: "sess-complete",
        scheduledAt: new Date("2026-12-12T10:00:00.000Z"),
        endedAt: new Date("2026-12-12T11:00:00.000Z"),
        interviewers: [{ userId: "u-marco", user: { name: "Marco Rossi" } }],
        feedbacks: [{ interviewerId: "u-marco", status: "submitted" }],
        applicationPhase: {
          applicationId: "app-done",
          positionPhase: { name: "Conoscitivo" },
          application: {
            positionId: "pos-1",
            candidate: { firstName: "Alice", lastName: "Serra" },
            position: { ownerId: "user-owner", title: "Backend" },
          },
        },
      },
    ]);

    const rows = await getOwnerWaitingForFeedback("user-owner");

    expect(rows).toEqual([
      {
        sessionId: "sess-blocked",
        applicationId: "app-sofia",
        positionId: "pos-1",
        ownerId: "user-owner",
        candidateName: "Sofia Riva",
        positionTitle: "Backend",
        phaseName: "Prova tecnica",
        scheduledAt: new Date("2026-12-12T10:00:00.000Z"),
        endedAt: new Date("2026-12-12T11:00:00.000Z"),
        totalInterviewers: 2,
        submittedCount: 1,
        missingInterviewers: [{ id: "u-luca", name: "Luca Ferri" }],
      },
    ]);
  });
});

describe("getInterviewerPhasesToPrepare", () => {
  const readiness = (items: number, interviewers = 1) => ({
    _count: { items, interviewers },
  });

  it("keeps a phase without checklist items and ignores the exercise", async () => {
    prismaMock.positionPhase.findMany.mockResolvedValue([
      {
        id: "phase-empty",
        name: "Conoscitivo",
        position: { id: "pos-1", title: "Backend", ownerId: "user-owner" },
        preparation: readiness(0),
      },
      {
        id: "phase-no-test",
        name: "Tecnico",
        position: { id: "pos-1", title: "Backend", ownerId: "user-owner" },
        preparation: readiness(2),
      },
      {
        id: "phase-no-preparation",
        name: "Finale",
        position: { id: "pos-2", title: "DevOps", ownerId: "user-owner" },
        preparation: null,
      },
    ]);

    const result = await getInterviewerPhasesToPrepare("user-1");

    expect(result.map((row) => row.positionPhaseId)).toEqual([
      "phase-empty",
      "phase-no-preparation",
    ]);
  });

  it("selects phases the user prepares or meets in an active session of theirs", async () => {
    prismaMock.positionPhase.findMany.mockResolvedValue([]);

    await getInterviewerPhasesToPrepare("user-1");

    expect(prismaMock.positionPhase.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          position: { status: { not: "closed" } },
          OR: [
            { preparation: { interviewers: { some: { userId: "user-1" } } } },
            {
              applicationPhases: {
                some: {
                  sessions: {
                    some: {
                      status: { in: ["scheduled", "in_progress"] },
                      interviewers: { some: { userId: "user-1" } },
                    },
                  },
                },
              },
            },
          ],
        },
      }),
    );
  });

  it("keeps a phase without preparation reached through a session", async () => {
    prismaMock.positionPhase.findMany.mockResolvedValue([
      {
        id: "phase-session-only",
        name: "Conoscitivo",
        position: { id: "pos-3", title: "Frontend", ownerId: "user-owner" },
        preparation: null,
      },
      {
        id: "phase-ready",
        name: "Tecnico",
        position: { id: "pos-3", title: "Frontend", ownerId: "user-owner" },
        preparation: readiness(3, 2),
      },
    ]);

    const result = await getInterviewerPhasesToPrepare("user-1");

    expect(result).toEqual([
      {
        positionId: "pos-3",
        positionPhaseId: "phase-session-only",
        ownerId: "user-owner",
        positionTitle: "Frontend",
        phaseName: "Conoscitivo",
      },
    ]);
  });
});

describe("application id reads", () => {
  it("returns the positions a candidate applied to", async () => {
    prismaMock.application.findMany.mockResolvedValue([
      { positionId: "pos-1" },
      { positionId: "pos-2" },
    ]);
    expect(await getCandidateApplicationPositionIds("cand-1")).toEqual([
      "pos-1",
      "pos-2",
    ]);
  });

  it("returns the recent application ids with the requested limit", async () => {
    prismaMock.application.findMany.mockResolvedValue([{ id: "app-1" }]);
    expect(await getRecentApplicationIds(5)).toEqual(["app-1"]);
    expect(prismaMock.application.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 5 }),
    );
  });
});
