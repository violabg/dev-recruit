import {
  APPLICATION_STAGE_PRESENTATION,
  BOARD_CLOSED_LABEL,
  getApplicationStagePresentation,
  WAITING_FOR_YOU_LABEL,
} from "@/lib/presentation/application-stage";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";

describe("APPLICATION_STAGE_PRESENTATION", () => {
  it("maps every stage to its Italian label and token tints", () => {
    expect(APPLICATION_STAGE_PRESENTATION.triage.label).toBe("Triage");
    expect(APPLICATION_STAGE_PRESENTATION.in_phases.label).toBe("In fase");
    expect(APPLICATION_STAGE_PRESENTATION.hired.label).toBe("Assunzione");
    expect(APPLICATION_STAGE_PRESENTATION.engaged.label).toBe("Ingaggio");
    expect(APPLICATION_STAGE_PRESENTATION.rejected.label).toBe("Non prosegue");
    expect(APPLICATION_STAGE_PRESENTATION.in_phases.badge).toBe(
      "bg-stage-progress/10 text-stage-progress",
    );
  });

  it("never uses palette colours, only stage tokens", () => {
    for (const value of Object.values(APPLICATION_STAGE_PRESENTATION)) {
      expect(value.badge).not.toMatch(/#|rgb|bg-red|bg-blue|bg-green/);
      expect(value.dot).toMatch(/^bg-stage-/);
    }
  });
});

describe("getApplicationStagePresentation", () => {
  it("returns the map entry for a known stage", () => {
    expect(getApplicationStagePresentation("rejected")).toEqual(
      APPLICATION_STAGE_PRESENTATION.rejected,
    );
  });

  it("falls back to the stage name with muted tokens", () => {
    expect(getApplicationStagePresentation("withdrawn")).toEqual({
      label: "withdrawn",
      badge: "bg-muted text-muted-foreground",
      dot: "bg-muted-foreground",
    });
  });
});

describe("board labels", () => {
  it("names the closed column and the waiting marker", () => {
    expect(BOARD_CLOSED_LABEL).toBe("Chiuse");
    expect(WAITING_FOR_YOU_LABEL).toBe("Tocca a te");
  });
});

describe("DECISION_OUTCOME_LABEL", () => {
  it("names every decision outcome in Italian", () => {
    expect(DECISION_OUTCOME_LABEL).toEqual({
      hired: "Assunzione",
      engaged: "Ingaggio",
      rejected: "Non prosegue",
    });
  });
});
