import { beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  getActionCenterForUser: vi.fn(),
  getApplicationsByPosition: vi.fn(),
  getApplicationDetail: vi.fn(),
  getPositionById: vi.fn(),
  getPositions: vi.fn(),
  getAgendaSessions: vi.fn(),
  getSessionPreparation: vi.fn(),
}));

vi.mock("@/lib/data/applications", () => ({
  getActionCenterForUser: data.getActionCenterForUser,
  getApplicationsByPosition: data.getApplicationsByPosition,
  getApplicationDetail: data.getApplicationDetail,
}));
vi.mock("@/lib/data/positions", () => ({
  getPositionById: data.getPositionById,
  getPositions: data.getPositions,
}));
vi.mock("@/lib/data/sessions", () => ({
  getAgendaSessions: data.getAgendaSessions,
  getSessionPreparation: data.getSessionPreparation,
}));

import { UserError } from "@/lib/services/user-error";
import {
  actionCenterTool,
  getApplicationTool,
  getInterviewTool,
  getPositionTool,
  listInterviewsTool,
  listPositionsTool,
  readTools,
} from "@/lib/mcp/tools/read";

const actor = { userId: "user-1" } as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("read tools registry", () => {
  it("lists one read tool per area", () => {
    expect(readTools.map((tool) => tool.name)).toEqual([
      "action_center",
      "list_positions",
      "get_position",
      "get_application",
      "list_interviews",
      "get_interview",
    ]);
    expect(readTools.every((tool) => tool.scope === "recruit:read")).toBe(true);
    expect(readTools.every((tool) => tool.readOnly)).toBe(true);
  });
});

describe("action_center", () => {
  it("summarises the queues of the actor", async () => {
    data.getActionCenterForUser.mockResolvedValue({
      actor: "owner",
      data: {
        triage: [{ applicationId: "app-1" }],
        readyForDecision: [{ applicationPhaseId: "ap-1" }],
        withoutSession: [],
        phasesToPrepare: [],
        finalDecisions: [],
        upcomingSessions: [],
        feedbackToWrite: [],
      },
    });

    const result = await actionCenterTool.handler(actor, { mineOnly: false });

    expect(result.text).toBe("Azioni: 1 CV da valutare, 1 fasi pronte, 0 sessioni in arrivo.");
    expect(result.auditSummary).toBe("triage=1 ready=1 sessions=0");
  });
});

describe("list_positions", () => {
  it("lists the titles with their status and the page data", async () => {
    data.getPositions.mockResolvedValue({
      positions: [
        { id: "pos-1", title: "Backend", status: "open", experienceLevel: "senior" },
      ],
      totalCount: 1,
      currentPage: 1,
      totalPages: 1,
    });

    const result = await listPositionsTool.handler(actor, {
      search: undefined,
      status: "all",
      page: 1,
    });

    expect(data.getPositions).toHaveBeenCalledWith({
      search: undefined,
      status: "all",
      page: 1,
      pageSize: 20,
    });
    expect(result.text).toBe("Backend (open)");
    expect(result.structured).toMatchObject({ totalCount: 1, currentPage: 1 });
  });
});

describe("get_position", () => {
  it("refuses an unknown position", async () => {
    data.getPositionById.mockResolvedValue(null);
    await expect(
      getPositionTool.handler(actor, { positionId: "pos-1" }),
    ).rejects.toThrow("Posizione non trovata");
  });

  it("returns the position with its applications", async () => {
    data.getPositionById.mockResolvedValue({
      id: "pos-1",
      title: "Backend",
      status: "open",
      experienceLevel: "senior",
      skills: ["Node.js"],
      softSkills: [],
      contractType: null,
      description: null,
    });
    data.getApplicationsByPosition.mockResolvedValue([
      { applicationId: "app-1" },
      { applicationId: "app-2" },
    ]);

    const result = await getPositionTool.handler(actor, { positionId: "pos-1" });

    expect(result.text).toBe("Backend: 2 candidature.");
    expect(result.auditSummary).toBe("position=pos-1 applications=2");
  });
});

describe("get_application", () => {
  it("refuses an unknown application", async () => {
    data.getApplicationDetail.mockResolvedValue(null);
    await expect(
      getApplicationTool.handler(actor, {
        applicationId: "app-1",
        includeCv: false,
      }),
    ).rejects.toThrow("Candidatura non trovata");
  });

  it("returns the application detail", async () => {
    data.getApplicationDetail.mockResolvedValue({
      id: "app-1",
      stage: "in_phases",
      candidate: { firstName: "Elena", lastName: "Ricci" },
      position: { title: "Backend" },
    });

    const result = await getApplicationTool.handler(actor, { applicationId: "app-1", includeCv: false });

    expect(result.text).toBe("Elena Ricci · Backend · in_phases");
    expect(result.auditSummary).toBe("application=app-1");
  });
});

describe("list_interviews", () => {
  const row = (id: string, iso: string, userId: string) => ({
    sessionId: id,
    scheduledAt: new Date(iso),
    candidateName: "Elena Ricci",
    positionTitle: "Backend",
    phaseName: "Tecnico",
    interviewers: [{ userId, name: "Marco" }],
  });

  it("filters by date range and by the viewer's panel", async () => {
    data.getAgendaSessions.mockResolvedValue([
      row("s1", "2026-11-18T10:00:00.000Z", "user-1"),
      row("s2", "2026-11-25T10:00:00.000Z", "user-2"),
    ]);

    const result = await listInterviewsTool.handler(actor, {
      from: "2026-11-17T00:00:00.000Z",
      to: "2026-11-20T00:00:00.000Z",
      mineOnly: true,
    });

    expect(result.auditSummary).toBe("count=1");
    expect(result.structured).toEqual({
      sessions: [expect.objectContaining({ sessionId: "s1" })],
    });
  });

  it("returns every session without filters", async () => {
    data.getAgendaSessions.mockResolvedValue([
      row("s1", "2026-11-18T10:00:00.000Z", "user-1"),
      row("s2", "2026-11-25T10:00:00.000Z", "user-2"),
    ]);
    const result = await listInterviewsTool.handler(actor, { mineOnly: false });
    expect(result.auditSummary).toBe("count=2");
  });
});

describe("get_interview", () => {
  it("refuses an unknown session", async () => {
    data.getSessionPreparation.mockResolvedValue(null);
    await expect(
      getInterviewTool.handler(actor, { interviewId: "sess-1" }),
    ).rejects.toThrow("Sessione non trovata");
  });

  it("returns the session preparation", async () => {
    data.getSessionPreparation.mockResolvedValue({
      id: "sess-1",
      candidate: { firstName: "Elena", lastName: "Ricci" },
      phase: { name: "Tecnico" },
    });

    const result = await getInterviewTool.handler(actor, {
      interviewId: "sess-1",
    });

    expect(result.text).toBe("Elena Ricci · Tecnico");
    expect(result.auditSummary).toBe("session=sess-1");
  });
});
