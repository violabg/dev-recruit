import { describe, expect, it } from "vitest";
import {
  actionCenterText,
  buildActionCenterWidget,
  buildApplicationFlowWidget,
  toneOf,
} from "@/lib/mcp/widgets/build";

describe("toneOf", () => {
  it("maps the stage tokens of the presentation maps", () => {
    expect(toneOf("bg-stage-pending/10 text-stage-pending")).toBe("pending");
    expect(toneOf("bg-stage-progress/10 text-stage-progress")).toBe("progress");
    expect(toneOf("bg-stage-done/10 text-stage-done")).toBe("done");
    expect(toneOf("bg-stage-cancelled/10 text-stage-cancelled")).toBe(
      "cancelled",
    );
    expect(toneOf("bg-stage-expired/10 text-stage-expired")).toBe("expired");
  });

  it("maps success and warning tints", () => {
    expect(toneOf("bg-success/10 text-success")).toBe("done");
    expect(toneOf("bg-warning/10 text-warning")).toBe("warning");
  });

  it("falls back to muted for unknown classes", () => {
    expect(toneOf("bg-muted text-muted-foreground")).toBe("muted");
    expect(toneOf("bg-stage-unknown")).toBe("muted");
    expect(toneOf("")).toBe("muted");
  });
});

describe("buildActionCenterWidget", () => {
  const data = {
    triage: [
      { applicationId: "app-1", positionId: "pos-1", ownerId: "u1", candidateName: "Elena Ricci", positionTitle: "Backend", createdAt: new Date() },
    ],
    readyForDecision: [],
    withoutSession: [
      { applicationId: "app-2", applicationPhaseId: "ap-2", positionId: "pos-1", ownerId: "u1", candidateName: "Luca Neri", positionTitle: "Backend", phaseName: "Tecnico", isPrepared: false },
    ],
    phasesToPrepare: [],
    finalDecisions: [],
    upcomingSessions: [],
    feedbackToWrite: [],
  };

  it("shows the owner's queues in board order, linking each row", () => {
    const widget = buildActionCenterWidget({ actor: "owner", data });

    expect(widget.actorLabel).toBe("Responsabile");
    expect(widget.queues.map((queue) => queue.key)).toEqual([
      "triage",
      "readyForDecision",
      "withoutSession",
      "phasesToPrepare",
      "finalDecisions",
    ]);
    const withoutSession = widget.queues[2].rows[0];
    expect(withoutSession.badge).toEqual({ label: "da preparare", tone: "warning" });
    expect(withoutSession.url).toContain("/dashboard/applications/app-2/sessions/new?phase=ap-2");
    expect(actionCenterText(widget)).toContain("CV da valutare: 1");
  });

  it("shows the interviewer's queues", () => {
    const widget = buildActionCenterWidget({ actor: "interviewer", data });
    expect(widget.queues.map((queue) => queue.key)).toEqual([
      "phasesToPrepare",
      "upcomingSessions",
      "feedbackToWrite",
    ]);
  });
});

describe("buildApplicationFlowWidget", () => {
  const detail = {
    id: "app-1",
    stage: "in_phases",
    stageChangedAt: new Date("2026-11-20T10:00:00.000Z"),
    candidate: { firstName: "Elena", lastName: "Ricci", doNotContact: false },
    position: { title: "Backend", ownerName: "Anna Conti" },
    phases: [
      {
        name: "Conoscitivo",
        status: "advanced",
        sessions: [
          { id: "s1", status: "completed", scheduledAt: new Date(), interviewers: [{ userId: "other", name: "Giulia" }] },
        ],
      },
      {
        name: "Tecnico",
        status: "session_planned",
        sessions: [
          { id: "s2", status: "scheduled", scheduledAt: new Date(), interviewers: [{ userId: "me", name: "Marco" }] },
        ],
      },
    ],
    futurePhases: [{ name: "Finale" }],
    decision: { outcome: "hired" },
  } as never;

  it("gives the responsible every session and the decision link", () => {
    const widget = buildApplicationFlowWidget(detail, "owner", "u1");
    expect(widget.track.map((station) => station.state)).toEqual(["done", "current", "todo"]);
    expect(widget.sessions).toHaveLength(2);
    expect(widget.decisionUrl).toContain("/dashboard/applications/app-1/decision");
  });

  it("gives an interviewer only their sessions and no decision", () => {
    const widget = buildApplicationFlowWidget(detail, "interviewer", "me");
    expect(widget.sessions.map((row) => row.url)).toEqual([
      expect.stringContaining("/dashboard/sessions/s2"),
    ]);
    expect(widget.decisionUrl).toBeNull();
  });

  it("never sends the stage to an interviewer", () => {
    const widget = buildApplicationFlowWidget(detail, "interviewer", "me");
    expect("stage" in widget).toBe(false);
    expect("stageSince" in widget).toBe(false);
    const closed = buildApplicationFlowWidget(
      { ...(detail as object), stage: "rejected" } as never,
      "interviewer",
      "me",
    );
    expect("stage" in closed).toBe(false);
    expect(closed.track.length).toBeGreaterThan(0);
  });

  it("sends the stage to the responsible and the administrator", () => {
    for (const actor of ["owner", "admin"] as const) {
      const widget = buildApplicationFlowWidget(detail, actor, "u1");
      expect(widget.stage).toBeDefined();
      expect(widget.stageSince).toBeDefined();
    }
  });
});
