import {
  APPLICATION_PHASE_STATUS_PRESENTATION,
  AWAITING_FEEDBACK_LABEL,
  PHASE_OUTCOME_LABEL,
  phaseProgressLabel,
} from "@/lib/presentation/application-phase";

describe("APPLICATION_PHASE_STATUS_PRESENTATION", () => {
  it("maps every status to its Italian label and token tints", () => {
    expect(APPLICATION_PHASE_STATUS_PRESENTATION.pending.label).toBe(
      "Da pianificare",
    );
    expect(APPLICATION_PHASE_STATUS_PRESENTATION.session_planned.label).toBe(
      "Sessione pianificata",
    );
    expect(APPLICATION_PHASE_STATUS_PRESENTATION.awaiting_decision.label).toBe(
      "In attesa",
    );
    expect(APPLICATION_PHASE_STATUS_PRESENTATION.advanced.label).toBe("Avanti");
    expect(APPLICATION_PHASE_STATUS_PRESENTATION.stopped.label).toBe("Stop");
  });

  it("uses only stage tokens", () => {
    for (const value of Object.values(APPLICATION_PHASE_STATUS_PRESENTATION)) {
      expect(value.badge).toMatch(/^bg-stage-/);
      expect(value.dot).toMatch(/^bg-stage-/);
    }
  });
});

describe("PHASE_OUTCOME_LABEL", () => {
  it("labels the two outcomes", () => {
    expect(PHASE_OUTCOME_LABEL).toEqual({ advance: "Avanti", stop: "Stop" });
  });
});

describe("phaseProgressLabel", () => {
  it("distinguishes a completed session awaiting feedback from a planned session", () => {
    expect(phaseProgressLabel("session_planned", true)).toBe(
      AWAITING_FEEDBACK_LABEL,
    );
    expect(phaseProgressLabel("session_planned", false)).toBe(
      "Sessione pianificata",
    );
    expect(phaseProgressLabel("awaiting_decision", true)).toBe("In attesa");
  });
});
