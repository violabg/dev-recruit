import { describe, expect, it } from "vitest";
import { scheduleFormWidget } from "@/lib/mcp/widgets/schedule-form";

const data = {
  applicationPhaseId: "ap-1",
  applicationId: "app-1",
  candidateName: "Elena Ricci",
  positionTitle: "Backend",
  phaseName: "Tecnico",
  positionId: "pos-1",
  positionPhaseId: "ph-1",
  isPrepared: true,
  defaultInterviewerIds: ["u1"],
  interviewerOptions: [
    { id: "u1", name: "Marco", email: "marco@example.com" },
    { id: "u2", name: "Giulia", email: "giulia@example.com" },
  ],
  hasActiveSession: false,
  activeSessionId: null,
};

describe("scheduleFormWidget", () => {
  it("defaults to the phase interviewers and one hour", () => {
    const widget = scheduleFormWidget(data, { applicationPhaseId: "ap-1" });

    expect(widget.prefill).toEqual({
      scheduledAt: "",
      durationMinutes: 60,
      meetingUrl: "",
      interviewerIds: ["u1"],
    });
    expect(widget.preparationUrl).toBeNull();
    expect(widget.activeSessionUrl).toBeNull();
    expect(widget.tools).toEqual({ schedule: "schedule_session" });
  });

  it("keeps only proposed interviewers that can be chosen", () => {
    const widget = scheduleFormWidget(data, {
      applicationPhaseId: "ap-1",
      interviewerIds: ["u2", "unknown", "u2"],
    });
    expect(widget.prefill.interviewerIds).toEqual(["u2"]);
  });

  it("warns about an unprepared phase and points to an active session", () => {
    const widget = scheduleFormWidget(
      { ...data, isPrepared: false, hasActiveSession: true, activeSessionId: "sess-1" },
      { applicationPhaseId: "ap-1" },
    );
    expect(widget.preparationUrl).toContain("/dashboard/positions/pos-1/phases/ph-1");
    expect(widget.activeSessionUrl).toContain("/dashboard/sessions/sess-1");
  });
});
