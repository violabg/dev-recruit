import {
  APPLICATION_STAGE_VALUES,
  applicationStageSchema,
  CLOSED_STAGE_VALUES,
  DECISION_OUTCOME_VALUES,
  decisionOutcomeSchema,
  practicalInfoSchema,
  recordApplicationDecisionSchema,
  triageApplicationSchema,
  updatePracticalInfoSchema,
} from "@/lib/schemas";

describe("application stage", () => {
  it("lists the five stages of the path", () => {
    expect(APPLICATION_STAGE_VALUES).toEqual([
      "triage",
      "in_phases",
      "hired",
      "engaged",
      "rejected",
    ]);
    expect(CLOSED_STAGE_VALUES).toEqual(["hired", "engaged", "rejected"]);
  });

  it("accepts every stage and refuses an unknown one", () => {
    for (const stage of APPLICATION_STAGE_VALUES) {
      expect(applicationStageSchema.safeParse(stage).success).toBe(true);
    }
    expect(applicationStageSchema.safeParse("withdrawn").error?.issues[0]?.message).toBe(
      "Stato della candidatura non valido",
    );
  });
});

describe("decision outcomes", () => {
  it("lists the three outcomes", () => {
    expect(DECISION_OUTCOME_VALUES).toEqual(["hired", "engaged", "rejected"]);
  });

  it("refuses an unknown outcome with the Italian message", () => {
    expect(decisionOutcomeSchema.safeParse("offer").error?.issues[0]?.message).toBe(
      "Esito della decisione non valido",
    );
  });
});

describe("triageApplicationSchema", () => {
  it("accepts in selezione with an optional note", () => {
    expect(
      triageApplicationSchema.parse({
        applicationId: "app-1",
        outcome: "in_selection",
        note: "Buon profilo",
      }),
    ).toMatchObject({ outcome: "in_selection" });
  });

  it("requires a reason for scartato", () => {
    const result = triageApplicationSchema.safeParse({
      applicationId: "app-1",
      outcome: "rejected",
    });
    expect(result.success).toBe(false);
  });

  it("accepts scartato with its reason", () => {
    expect(
      triageApplicationSchema.parse({
        applicationId: "app-1",
        outcome: "rejected",
        reasonId: "reason-1",
      }),
    ).toMatchObject({ outcome: "rejected", reasonId: "reason-1" });
  });
});

describe("practicalInfoSchema", () => {
  it("accepts every field", () => {
    const parsed = practicalInfoSchema.parse({
      expectedCompensation: 40000,
      noticePeriod: "30 giorni",
      availableFrom: "2026-12-01",
      workMode: "hybrid",
      location: "Milano",
    });
    expect(parsed.workMode).toBe("hybrid");
  });

  it("refuses a negative compensation, an invalid date and an unknown work mode", () => {
    expect(
      practicalInfoSchema.safeParse({ expectedCompensation: -1 }).error?.issues[0]
        ?.message,
    ).toBe("Valore non valido");
    expect(
      practicalInfoSchema.safeParse({ availableFrom: "01/12/2026" }).error
        ?.issues[0]?.message,
    ).toBe("Data non valida");
    expect(
      practicalInfoSchema.safeParse({ workMode: "sede" }).error?.issues[0]?.message,
    ).toBe("Modalità non valida");
  });

  it("is wrapped by the update input", () => {
    expect(
      updatePracticalInfoSchema.safeParse({
        applicationId: "app-1",
        practicalInfo: {},
      }).success,
    ).toBe(true);
  });
});

describe("recordApplicationDecisionSchema", () => {
  const base = { applicationId: "app-1" };

  it("accepts a hired decision with RAL and contract", () => {
    expect(
      recordApplicationDecisionSchema.parse({
        ...base,
        outcome: "hired",
        salary: 42000,
        contractType: "Tempo indeterminato",
      }),
    ).toMatchObject({ outcome: "hired" });
  });

  it("refuses hired without RAL or contract", () => {
    expect(
      recordApplicationDecisionSchema.safeParse({ ...base, outcome: "hired" })
        .error?.issues[0]?.message,
    ).toBe("Indica RAL e contratto");
  });

  it("accepts an engaged decision with rate and duration", () => {
    expect(
      recordApplicationDecisionSchema.safeParse({
        ...base,
        outcome: "engaged",
        dailyRate: 450,
        durationMonths: 6,
      }).success,
    ).toBe(true);
  });

  it("refuses engaged without rate or duration", () => {
    expect(
      recordApplicationDecisionSchema.safeParse({
        ...base,
        outcome: "engaged",
        dailyRate: 450,
      }).error?.issues[0]?.message,
    ).toBe("Indica tariffa e durata");
  });

  it("requires a reason for rejected", () => {
    expect(
      recordApplicationDecisionSchema.safeParse({ ...base, outcome: "rejected" })
        .error?.issues[0]?.message,
    ).toBe("Scegli un motivo");
  });

  it("refuses a note longer than 2000 characters", () => {
    expect(
      recordApplicationDecisionSchema.safeParse({
        ...base,
        outcome: "rejected",
        reasonId: "reason-1",
        note: "x".repeat(2001),
      }).success,
    ).toBe(false);
  });
});
