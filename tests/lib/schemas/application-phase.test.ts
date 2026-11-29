import {
  advanceApplicationPhaseSchema,
  APPLICATION_PHASE_STATUS_VALUES,
  PHASE_OUTCOME_VALUES,
  stopApplicationSchema,
} from "@/lib/schemas";

describe("application phase values", () => {
  it("lists the statuses of a phase in order", () => {
    expect(APPLICATION_PHASE_STATUS_VALUES).toEqual([
      "pending",
      "session_planned",
      "awaiting_decision",
      "advanced",
      "stopped",
    ]);
  });

  it("lists the two outcomes", () => {
    expect(PHASE_OUTCOME_VALUES).toEqual(["advance", "stop"]);
  });
});

describe("advanceApplicationPhaseSchema", () => {
  it("requires the application phase id", () => {
    expect(
      advanceApplicationPhaseSchema.parse({ applicationPhaseId: "phase-1" }),
    ).toEqual({ applicationPhaseId: "phase-1" });
  });

  it("refuses an empty id", () => {
    const result = advanceApplicationPhaseSchema.safeParse({
      applicationPhaseId: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("L'ID è obbligatorio");
  });
});

describe("stopApplicationSchema", () => {
  it("requires a reason id", () => {
    const result = stopApplicationSchema.safeParse({ applicationId: "app-1" });
    expect(result.success).toBe(false);
  });

  it("accepts a reason and an optional note", () => {
    const parsed = stopApplicationSchema.parse({
      applicationId: "app-1",
      reasonId: "reason-1",
      note: "Aspettative troppo alte",
    });
    expect(parsed.reasonId).toBe("reason-1");
    expect(parsed.note).toBe("Aspettative troppo alte");
  });
});
