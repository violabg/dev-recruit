import {
  boardColumnOf,
  CLOSED_STAGES,
  furthestApplication,
  isClosedStage,
  STAGE_ORDER,
  stageRank,
} from "@/lib/utils/application-stage";

describe("STAGE_ORDER", () => {
  it("follows the path from triage to the closed outcomes", () => {
    expect(STAGE_ORDER).toEqual([
      "triage",
      "in_phases",
      "hired",
      "engaged",
      "rejected",
    ]);
    expect(CLOSED_STAGES).toEqual(["hired", "engaged", "rejected"]);
  });

  it("ranks the stages by their position in the path", () => {
    expect(stageRank("triage")).toBe(0);
    expect(stageRank("in_phases")).toBe(1);
    expect(stageRank("rejected")).toBe(4);
  });
});

describe("isClosedStage", () => {
  it("is true only for the closed outcomes", () => {
    expect(isClosedStage("hired")).toBe(true);
    expect(isClosedStage("engaged")).toBe(true);
    expect(isClosedStage("rejected")).toBe(true);
    expect(isClosedStage("triage")).toBe(false);
    expect(isClosedStage("in_phases")).toBe(false);
  });
});

describe("furthestApplication", () => {
  const at = (iso: string) => new Date(iso);

  it("picks the furthest open application, ties by the latest change", () => {
    const result = furthestApplication([
      { id: "a", stage: "triage" as const, stageChangedAt: at("2026-11-01T09:00:00Z") },
      { id: "b", stage: "in_phases" as const, stageChangedAt: at("2026-11-01T08:00:00Z") },
      { id: "c", stage: "in_phases" as const, stageChangedAt: at("2026-11-02T08:00:00Z") },
    ]);
    expect(result?.id).toBe("c");
  });

  it("prefers an open application over a closed one", () => {
    const result = furthestApplication([
      { id: "closed", stage: "hired" as const, stageChangedAt: at("2026-11-05T08:00:00Z") },
      { id: "open", stage: "triage" as const, stageChangedAt: at("2026-11-01T08:00:00Z") },
    ]);
    expect(result?.id).toBe("open");
  });

  it("falls back to the most recent hired or engaged, then rejected", () => {
    const hired = furthestApplication([
      { id: "rejected", stage: "rejected" as const, stageChangedAt: at("2026-11-05T08:00:00Z") },
      { id: "hired", stage: "hired" as const, stageChangedAt: at("2026-11-01T08:00:00Z") },
    ]);
    expect(hired?.id).toBe("hired");

    const rejected = furthestApplication([
      { id: "rejected", stage: "rejected" as const, stageChangedAt: at("2026-11-01T08:00:00Z") },
      { id: "rejected-2", stage: "rejected" as const, stageChangedAt: at("2026-11-03T08:00:00Z") },
    ]);
    expect(rejected?.id).toBe("rejected-2");
  });

  it("returns null with no applications", () => {
    expect(furthestApplication([])).toBeNull();
  });
});

describe("boardColumnOf", () => {
  it("puts closed applications in the closed column", () => {
    expect(
      boardColumnOf({
        stage: "hired",
        currentPhase: { positionPhaseId: "phase-1" },
      }),
    ).toBe("closed");
  });

  it("puts triage and applications without a current phase in triage", () => {
    expect(boardColumnOf({ stage: "triage", currentPhase: null })).toBe(
      "triage",
    );
    expect(boardColumnOf({ stage: "in_phases", currentPhase: null })).toBe(
      "triage",
    );
  });

  it("puts an application in phases in its current phase", () => {
    expect(
      boardColumnOf({
        stage: "in_phases",
        currentPhase: { positionPhaseId: "phase-2" },
      }),
    ).toBe("phase:phase-2");
  });
});
