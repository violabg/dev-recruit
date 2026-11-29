import {
  compensationLabel,
  PREPARATION_ITEM_ORIGIN_LABEL,
  SESSION_FEEDBACK_STATUS_PRESENTATION,
  SESSION_STATUS_PRESENTATION,
  EXERCISE_OUTCOME_LABEL,
  EXERCISE_OUTCOME_TINT,
  WORK_MODE_LABEL,
} from "@/components/sessions/session-presentation";

describe("SESSION_STATUS_PRESENTATION", () => {
  it("labels every session status in Italian", () => {
    expect(SESSION_STATUS_PRESENTATION.scheduled.label).toBe("Pianificata");
    expect(SESSION_STATUS_PRESENTATION.in_progress.label).toBe("In corso");
    expect(SESSION_STATUS_PRESENTATION.completed.label).toBe("Conclusa");
    expect(SESSION_STATUS_PRESENTATION.cancelled.label).toBe("Annullata");
    expect(SESSION_STATUS_PRESENTATION.no_show.label).toBe("Non presentata");
  });

  it("uses only stage tokens", () => {
    for (const value of Object.values(SESSION_STATUS_PRESENTATION)) {
      expect(value.badge).toMatch(/^bg-stage-/);
      expect(value.dot).toMatch(/^bg-stage-/);
    }
  });
});

describe("SESSION_FEEDBACK_STATUS_PRESENTATION", () => {
  it("labels draft and submitted", () => {
    expect(SESSION_FEEDBACK_STATUS_PRESENTATION.draft.label).toBe("Bozza");
    expect(SESSION_FEEDBACK_STATUS_PRESENTATION.submitted.label).toBe("Inviato");
    expect(SESSION_FEEDBACK_STATUS_PRESENTATION.draft.badge).toMatch(
      /^bg-warning/,
    );
    expect(SESSION_FEEDBACK_STATUS_PRESENTATION.submitted.badge).toMatch(
      /^bg-success/,
    );
  });
});

describe("exercise outcomes", () => {
  it("labels and tints every outcome", () => {
    expect(EXERCISE_OUTCOME_LABEL).toEqual({
      positive: "Positivo",
      partial: "Parziale",
      negative: "Negativo",
      not_taken: "Non svolto",
    });
    expect(EXERCISE_OUTCOME_TINT.not_taken).toBe("bg-muted text-muted-foreground");
    expect(EXERCISE_OUTCOME_TINT.positive).toBe("bg-success/10 text-success");
  });
});

describe("preparation origins and work modes", () => {
  it("labels the origins of a preparation item", () => {
    expect(PREPARATION_ITEM_ORIGIN_LABEL).toEqual({
      manual: "Manuale",
      position: "Dalla posizione",
      cv: "CV",
      resume_gap: "Lacuna CV",
    });
  });

  it("labels the work modes", () => {
    expect(WORK_MODE_LABEL).toEqual({
      onsite: "Sede",
      hybrid: "Ibrido",
      remote: "Remoto",
    });
  });
});

describe("compensationLabel", () => {
  it("is a RAL for internal positions and a daily rate for external ones", () => {
    expect(compensationLabel("internal")).toBe("RAL attesa");
    expect(compensationLabel("external")).toBe("Tariffa giornaliera");
  });
});
