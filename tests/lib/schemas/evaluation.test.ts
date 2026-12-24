import {
  answerEvaluationsSchema,
  answerEvaluationSchema,
  evaluationResultSchema,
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

describe("resumeEvaluationResultSchema", () => {
  const valid = {
    evaluation: "Valutazione",
    strengths: ["Forza"],
    weaknesses: ["Debolezza"],
    recommendation: "Avanti",
    fitScore: 80,
  };

  it("accepts a CV evaluation", () => {
    expect(resumeEvaluationResultSchema.parse(valid).fitScore).toBe(80);
  });

  it("refuses a fit score above 100", () => {
    expect(
      resumeEvaluationResultSchema.safeParse({ ...valid, fitScore: 101 }).success,
    ).toBe(false);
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

describe("answerEvaluationsSchema", () => {
  it("stores answer evaluations without text", () => {
    const parsed = answerEvaluationsSchema.parse({
      "question-1": { score: 5, strengths: ["A"], weaknesses: [] },
    });
    expect(parsed["question-1"].score).toBe(5);
    expect(answerEvaluationSchema.safeParse({ score: 5 }).success).toBe(false);
  });
});
