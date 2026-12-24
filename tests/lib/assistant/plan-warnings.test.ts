import { beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  findInterviewerOverlaps: vi.fn(),
  getSessionPreparationFor: vi.fn(),
}));
vi.mock("@/lib/data/interviewer-overlaps", () => ({
  findInterviewerOverlaps: data.findInterviewerOverlaps,
}));
vi.mock("@/lib/data/sessions", () => ({
  getSessionPreparationFor: data.getSessionPreparationFor,
}));

import { withOverlapWarnings } from "@/lib/assistant/plan-warnings";
import {
  assistantPlanSchema,
  type AssistantPlanStep,
} from "@/lib/schemas/assistant-plan";

const user = { id: "owner", actor: "owner" } as const;

const schedule = (
  id: string,
  time: string,
  interviewerIds = ["giulia"],
  warning?: string,
): AssistantPlanStep => ({
  id,
  label: "Pianifica la sessione",
  warning,
  action: "schedule_session",
  params: {
    applicationPhaseId: `phase-${id}`,
    scheduledAt: `2027-01-11T${time}:00+01:00`,
    durationMinutes: 60,
    interviewerIds,
  },
});

const move = (params: object): AssistantPlanStep => ({
  id: "move",
  label: "Sposta la sessione",
  action: "reschedule_session",
  params: { sessionId: "sess-1", ...params },
});

const busy = (sessionId: string, name = "Giulia Bianchi") => ({
  key: `${sessionId}-${name}`,
  sessionId,
  name,
  scheduledAt: new Date("2027-01-11T09:00:00Z"),
  endsAt: new Date("2027-01-11T10:00:00Z"),
});

async function warnings(...steps: AssistantPlanStep[]) {
  const plan = await withOverlapWarnings(user, {
    title: "Pianifica",
    summary: "Le sessioni",
    steps,
  });
  // The card sends the steps back: they must stay valid
  expect(assistantPlanSchema.safeParse(plan).success).toBe(true);
  return plan.steps.map((step) => step.warning);
}

beforeEach(() => {
  vi.resetAllMocks();
  data.findInterviewerOverlaps.mockResolvedValue([]);
  data.getSessionPreparationFor.mockResolvedValue({
    scheduledAt: new Date("2027-01-11T09:00:00Z"),
    durationMinutes: 90,
    meetingUrl: null,
    interviewers: [{ userId: "giulia", name: "Giulia" }],
  });
});

describe("withOverlapWarnings", () => {
  it("says who is busy and when, before the step's own warning", async () => {
    data.findInterviewerOverlaps.mockResolvedValue([busy("other")]);
    expect(
      await warnings(schedule("s1", "10:30", ["giulia"], "Non ricontattare.")),
    ).toEqual([
      "Giulia Bianchi ha già una sessione il 11 gen dalle 10:00 alle 11:00. Non ricontattare.",
    ]);
  });

  it("leaves a free time and the other steps alone", async () => {
    const publish: AssistantPlanStep = {
      id: "p",
      label: "Pubblica",
      action: "publish_position",
      params: { positionId: "pos-1" },
    };
    expect(await warnings(publish, schedule("s1", "10:00"))).toEqual([
      undefined,
      undefined,
    ]);
    expect(data.findInterviewerOverlaps).toHaveBeenCalledTimes(1);
  });

  it("compares the sessions of the plan with each other", async () => {
    expect(
      await warnings(
        schedule("s1", "10:00"),
        schedule("s2", "10:30"),
        schedule("s3", "11:30"),
        schedule("s4", "10:00", ["marco"]),
      ),
    ).toEqual([
      undefined,
      "Stesso orario e intervistatore del passaggio 1.",
      undefined,
      undefined,
    ]);
  });

  it("checks a move with the duration and panel it keeps, never against itself", async () => {
    await warnings(move({ scheduledAt: "2027-01-12T10:00:00+01:00" }));
    expect(data.findInterviewerOverlaps).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: "sess-1",
        scheduledAt: "2027-01-12T10:00:00+01:00",
        durationMinutes: 90,
        interviewerIds: ["giulia"],
      }),
    );
  });

  it("does not count the old time of a session the plan has moved", async () => {
    data.findInterviewerOverlaps
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([busy("sess-1")]);
    expect(
      await warnings(
        move({ scheduledAt: "2027-01-12T10:00:00+01:00" }),
        schedule("s1", "10:00"),
      ),
    ).toEqual([undefined, undefined]);
  });

  it("keeps a long list within the limit and admits a failed check", async () => {
    data.findInterviewerOverlaps.mockResolvedValueOnce(
      Array.from({ length: 5 }, (_, i) => busy(`o${i}`)),
    );
    const [long] = await warnings(
      schedule("s1", "10:00", ["giulia"], "x".repeat(300)),
    );
    expect(long).toContain("Altre sovrapposizioni: 3.");
    expect(long).toHaveLength(300);

    data.findInterviewerOverlaps.mockRejectedValueOnce(new Error("db"));
    expect(await warnings(schedule("s1", "10:00"))).toEqual([
      "Sovrapposizioni degli intervistatori non verificate.",
    ]);
  });
});
