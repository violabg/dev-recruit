import {
  adminApplicationFormSchema,
  adminApplicationPhaseFormSchema,
  adminCandidateFormSchema,
  adminDecisionFormSchema,
  adminFeedbackFormSchema,
  adminPositionFormSchema,
  adminExerciseFormSchema,
  adminSessionFormSchema,
} from "@/lib/schemas";

describe("adminPositionFormSchema", () => {
  const valid = {
    title: "Sviluppatore backend",
    description: null,
    status: "open",
    ownerId: "user-1",
    engagementType: "internal",
  };

  it("accepts a valid position", () => {
    expect(adminPositionFormSchema.parse(valid).status).toBe("open");
  });

  it("requires a title, a responsible and a known engagement type", () => {
    expect(
      adminPositionFormSchema.safeParse({ ...valid, title: "" }).error?.issues[0]
        ?.message,
    ).toBe("Il titolo deve avere almeno 2 caratteri");
    expect(
      adminPositionFormSchema.safeParse({ ...valid, ownerId: "" }).error
        ?.issues[0]?.message,
    ).toBe("Scegli un responsabile");
    expect(
      adminPositionFormSchema.safeParse({ ...valid, engagementType: "other" })
        .success,
    ).toBe(false);
  });
});

describe("adminCandidateFormSchema", () => {
  const valid = {
    firstName: "Elena",
    lastName: "Ricci",
    email: "  Elena@Example.COM ",
    doNotContact: false,
    doNotContactNote: null,
  };

  it("normalises the email", () => {
    expect(adminCandidateFormSchema.parse(valid).email).toBe(
      "elena@example.com",
    );
  });

  it("refuses a malformed email", () => {
    expect(
      adminCandidateFormSchema.safeParse({ ...valid, email: "not-an-email" })
        .success,
    ).toBe(false);
  });

  it("refuses a doNotContactNote longer than 500 characters", () => {
    expect(
      adminCandidateFormSchema.safeParse({
        ...valid,
        doNotContactNote: "x".repeat(501),
      }).error?.issues[0]?.message,
    ).toBe("Massimo 500 caratteri");
  });
});

describe("adminApplicationFormSchema", () => {
  const valid = {
    stage: "in_phases",
    triageReasonId: null,
    triageNote: null,
    practicalInfo: null,
  };

  it("accepts every stage, closed ones included", () => {
    for (const stage of ["triage", "in_phases", "hired", "engaged", "rejected"]) {
      expect(adminApplicationFormSchema.safeParse({ ...valid, stage }).success).toBe(
        true,
      );
    }
  });

  it("refuses an unknown stage", () => {
    expect(
      adminApplicationFormSchema.safeParse({ ...valid, stage: "withdrawn" })
        .success,
    ).toBe(false);
  });

  it("accepts practical information", () => {
    expect(
      adminApplicationFormSchema.parse({
        ...valid,
        practicalInfo: { expectedCompensation: 40000, workMode: "hybrid" },
      }).practicalInfo,
    ).toEqual({ expectedCompensation: 40000, workMode: "hybrid" });
  });
});

describe("adminApplicationPhaseFormSchema", () => {
  it("accepts the phase statuses and outcomes", () => {
    expect(
      adminApplicationPhaseFormSchema.parse({
        status: "stopped",
        outcome: "stop",
        reasonId: "reason-1",
        note: "Nota",
      }),
    ).toMatchObject({ status: "stopped", outcome: "stop" });
  });

  it("accepts a null outcome and reason", () => {
    expect(
      adminApplicationPhaseFormSchema.safeParse({
        status: "pending",
        outcome: null,
        reasonId: null,
        note: null,
      }).success,
    ).toBe(true);
  });

  it("refuses an unknown status", () => {
    expect(
      adminApplicationPhaseFormSchema.safeParse({
        status: "waiting",
        outcome: null,
        reasonId: null,
        note: null,
      }).success,
    ).toBe(false);
  });
});

describe("adminDecisionFormSchema", () => {
  const cleared = {
    decision: null,
    decisionReasonId: null,
    decisionNote: null,
    decisionSalary: null,
    decisionContractType: null,
    decisionDailyRate: null,
    decisionDurationMonths: null,
  };

  it("accepts clearing the decision", () => {
    expect(adminDecisionFormSchema.parse(cleared).decision).toBeNull();
  });

  it("accepts an outcome with its economic terms", () => {
    const parsed = adminDecisionFormSchema.parse({
      ...cleared,
      decision: "hired",
      decisionSalary: 42000,
      decisionContractType: "Tempo indeterminato",
    });
    expect(parsed.decision).toBe("hired");
    expect(parsed.decisionSalary).toBe(42000);
  });

  it("drops the terms of another outcome", () => {
    const filled = {
      decisionReasonId: "r1",
      decisionNote: "Nota",
      decisionSalary: 42000,
      decisionContractType: "Tempo indeterminato",
      decisionDailyRate: 300,
      decisionDurationMonths: 6,
    };
    const kept = (decision: string | null) =>
      Object.entries(adminDecisionFormSchema.parse({ ...filled, decision }))
        .filter(([key, value]) => key !== "decision" && value !== null)
        .map(([key]) => key)
        .sort();
    expect(kept("hired")).toEqual(["decisionContractType", "decisionNote", "decisionSalary"]);
    expect(kept("engaged")).toEqual(["decisionDailyRate", "decisionDurationMonths", "decisionNote"]);
    expect(kept("rejected")).toEqual(["decisionNote", "decisionReasonId"]);
    expect(kept(null)).toEqual([]);
  });

  it("refuses an unknown outcome or a negative salary", () => {
    expect(
      adminDecisionFormSchema.safeParse({ ...cleared, decision: "offer" })
        .success,
    ).toBe(false);
    expect(
      adminDecisionFormSchema.safeParse({
        ...cleared,
        decision: "hired",
        decisionSalary: -1,
      }).success,
    ).toBe(false);
  });

  it("refuses notes longer than 2000 characters", () => {
    expect(
      adminDecisionFormSchema.safeParse({
        ...cleared,
        decisionNote: "x".repeat(2001),
      }).success,
    ).toBe(false);
  });
});

describe("adminExerciseFormSchema", () => {
  it("requires a title and a time limit in range", () => {
    expect(adminExerciseFormSchema.parse({ title: "Test", timeLimit: null }).title).toBe(
      "Test",
    );
    expect(
      adminExerciseFormSchema.safeParse({ title: "T", timeLimit: null }).error
        ?.issues[0]?.message,
    ).toBe("Il titolo deve avere almeno 2 caratteri");
    expect(
      adminExerciseFormSchema.safeParse({ title: "Test", timeLimit: 0 }).error
        ?.issues[0]?.message,
    ).toBe("Minimo 1 minuto");
    expect(
      adminExerciseFormSchema.safeParse({ title: "Test", timeLimit: 481 }).error
        ?.issues[0]?.message,
    ).toBe("Massimo 480 minuti");
  });
});

describe("adminSessionFormSchema", () => {
  const valid = {
    scheduledAt: "2026-11-18T10:00:00+01:00",
    durationMinutes: 60,
    meetingUrl: null,
    status: "scheduled",
  };

  it("accepts a valid session", () => {
    expect(adminSessionFormSchema.parse(valid).durationMinutes).toBe(60);
  });

  it("accepts an empty or valid meeting link and rejects a space", () => {
    expect(adminSessionFormSchema.safeParse({ ...valid, meetingUrl: "" }).success).toBe(true);
    expect(
      adminSessionFormSchema.safeParse({ ...valid, meetingUrl: "https://meet.example/a" }).success,
    ).toBe(true);
    expect(
      adminSessionFormSchema.safeParse({ ...valid, meetingUrl: "https://meet.example/a b" }).error
        ?.issues[0]?.message,
    ).toBe("Link della riunione non valido");
  });

  it("requires an offset in the date", () => {
    expect(
      adminSessionFormSchema.safeParse({
        ...valid,
        scheduledAt: "2026-11-18T10:00:00",
      }).error?.issues[0]?.message,
    ).toBe("Data e ora non valide");
  });

  it("refuses a duration under 10 or over 480 minutes", () => {
    expect(
      adminSessionFormSchema.safeParse({ ...valid, durationMinutes: 5 }).success,
    ).toBe(false);
    expect(
      adminSessionFormSchema.safeParse({ ...valid, durationMinutes: 481 })
        .success,
    ).toBe(false);
  });

  it("refuses an unknown status", () => {
    expect(
      adminSessionFormSchema.safeParse({ ...valid, status: "draft" }).success,
    ).toBe(false);
  });
});

describe("adminFeedbackFormSchema", () => {
  it("accepts empty notes and the reopen flag", () => {
    expect(
      adminFeedbackFormSchema.parse({
        opinion: null,
        notes: null,
        exerciseOutcome: null,
        reopen: true,
      }).reopen,
    ).toBe(true);
  });

  it("refuses notes longer than 8000 characters", () => {
    expect(
      adminFeedbackFormSchema.safeParse({
        opinion: null,
        notes: "x".repeat(8001),
        exerciseOutcome: null,
        reopen: false,
      }).success,
    ).toBe(false);
  });

  it("accepts every exercise outcome", () => {
    for (const exerciseOutcome of ["positive", "partial", "negative", "not_taken"]) {
      expect(
        adminFeedbackFormSchema.safeParse({
          opinion: "unsure",
          notes: null,
          exerciseOutcome,
          reopen: false,
        }).success,
      ).toBe(true);
    }
  });
});
