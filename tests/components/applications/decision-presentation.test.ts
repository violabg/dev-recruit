import {
  DECISION_OUTCOME_LABEL,
  DECISION_OUTCOME_OPTIONS,
} from "@/components/applications/decision/decision-presentation";

describe("decision presentation", () => {
  it("labels the three outcomes in Italian", () => {
    expect(DECISION_OUTCOME_LABEL.hired).toBe("Assunto");
    expect(DECISION_OUTCOME_LABEL.engaged).toBe("Ingaggiato");
    expect(DECISION_OUTCOME_LABEL.rejected).toBe("Scartato");
  });

  it("builds one option per outcome, in the schema order", () => {
    expect(DECISION_OUTCOME_OPTIONS).toEqual([
      { value: "hired", label: "Assunto" },
      { value: "engaged", label: "Ingaggiato" },
      { value: "rejected", label: "Scartato" },
    ]);
  });
});
