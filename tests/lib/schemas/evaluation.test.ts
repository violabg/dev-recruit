import {
  answerEvaluationsSchema,
  answerEvaluationSchema,
  assessmentEvaluationInputSchema,
  evaluationNotesSchema,
  evaluationResultSchema,
  overallEvaluationSchema,
  resumeEvaluationRequestSchema,
  resumeEvaluationResultSchema,
} from "@/lib/schemas";

describe("evaluationResultSchema", () => {
  const valid = {
    evaluation: "Risposta chiara",
    score: 7,
    strengths: ["Chiarezza"],
    weaknesses: ["Dettagli"],
  };

  it("accepts a score from 0 to 10", () => {
    expect(evaluationResultSchema.parse(valid).score).toBe(7);
  });

  it("refuses a score outside the range", () => {
    expect(evaluationResultSchema.safeParse({ ...valid, score: -1 }).success).toBe(
      false,
    );
    expect(evaluationResultSchema.safeParse({ ...valid, score: 11 }).success).toBe(
      false,
    );
  });
});

describe("overallEvaluationSchema", () => {
  const valid = {
    evaluation: "Valutazione",
    strengths: ["Forza"],
    weaknesses: ["Debolezza"],
    recommendation: "Avanti",
    fitScore: 80,
  };

  it("accepts an overall evaluation", () => {
    expect(overallEvaluationSchema.parse(valid).fitScore).toBe(80);
  });

  it("refuses a fit score above 100", () => {
    expect(
      overallEvaluationSchema.safeParse({ ...valid, fitScore: 101 }).success,
    ).toBe(false);
  });

  it("is the shape of the resume evaluation result", () => {
    expect(resumeEvaluationResultSchema.safeParse(valid).success).toBe(true);
  });
});

describe("resumeEvaluationRequestSchema", () => {
  it("requires a candidate and a position", () => {
    expect(
      resumeEvaluationRequestSchema.safeParse({
        candidateId: "cand-1",
        positionId: "pos-1",
      }).success,
    ).toBe(true);
    expect(resumeEvaluationRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe("assessment evaluation inputs", () => {
  it("accepts per-question results keyed by question id", () => {
    const result = assessmentEvaluationInputSchema.parse({
      assessmentId: "ass-1",
      questionEvaluations: {
        "question-1": {
          evaluation: "Ok",
          score: 8,
          strengths: [],
          weaknesses: [],
          maxScore: 10,
        },
      },
    });
    expect(result.questionEvaluations["question-1"].score).toBe(8);
  });

  it("stores answer evaluations without text", () => {
    const parsed = answerEvaluationsSchema.parse({
      "question-1": { score: 5, strengths: ["A"], weaknesses: [] },
    });
    expect(parsed["question-1"].score).toBe(5);
    expect(answerEvaluationSchema.safeParse({ score: 5 }).success).toBe(false);
  });
});

describe("evaluationNotesSchema", () => {
  it("accepts notes up to 10000 characters", () => {
    expect(
      evaluationNotesSchema.parse({ id: "eval-1", notes: "x".repeat(10000) })
        .notes,
    ).toHaveLength(10000);
  });

  it("refuses longer notes with the Italian message", () => {
    expect(
      evaluationNotesSchema.safeParse({ id: "eval-1", notes: "x".repeat(10001) })
        .error?.issues[0]?.message,
    ).toBe("Le note non possono superare 10000 caratteri");
  });
});
