import {
  DECISION_OUTCOME_LABEL,
  DECISION_OUTCOME_OPTIONS,
} from "@/lib/presentation/decision";

describe("decision presentation", () => {
  it("labels the three outcomes in Italian", () => {
    expect(DECISION_OUTCOME_LABEL.hired).toBe("Assunzione");
    expect(DECISION_OUTCOME_LABEL.engaged).toBe("Ingaggio");
    expect(DECISION_OUTCOME_LABEL.rejected).toBe("Non prosegue");
  });

  it("builds one option per outcome, in the schema order", () => {
    expect(DECISION_OUTCOME_OPTIONS).toEqual([
      { value: "hired", label: "Assunzione" },
      { value: "engaged", label: "Ingaggio" },
      { value: "rejected", label: "Non prosegue" },
    ]);
  });
});
