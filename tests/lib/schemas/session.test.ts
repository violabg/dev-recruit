import {
  aiSessionQuestionsSchema,
  dictationRequestSchema,
  rescheduleSessionSchema,
  saveSessionFeedbackSchema,
  saveSessionQuestionsSchema,
  scheduleSessionSchema,
  sessionIdSchema,
} from "@/lib/schemas";

const when = {
  scheduledAt: "2026-11-17T10:00:00+01:00",
  durationMinutes: 60,
  interviewerIds: ["user-1"],
};

describe("scheduleSessionSchema", () => {
  it("accepts a valid session", () => {
    const parsed = scheduleSessionSchema.parse({
      applicationPhaseId: "phase-1",
      ...when,
    });
    expect(parsed.durationMinutes).toBe(60);
    expect(parsed.interviewerIds).toEqual(["user-1"]);
  });

  it("requires an offset in the date", () => {
    const result = scheduleSessionSchema.safeParse({
      applicationPhaseId: "phase-1",
      ...when,
      scheduledAt: "2026-11-17T10:00:00",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Data e ora non valide");
  });

  it("refuses a duration below 10 and above 480 minutes", () => {
    const tooShort = scheduleSessionSchema.safeParse({
      applicationPhaseId: "phase-1",
      ...when,
      durationMinutes: 5,
    });
    expect(tooShort.error?.issues[0]?.message).toBe("Durata minima 10 minuti");

    const tooLong = scheduleSessionSchema.safeParse({
      applicationPhaseId: "phase-1",
      ...when,
      durationMinutes: 481,
    });
    expect(tooLong.error?.issues[0]?.message).toBe("Durata massima 480 minuti");
  });

  it("requires at least one interviewer and no duplicates", () => {
    const none = scheduleSessionSchema.safeParse({
      applicationPhaseId: "phase-1",
      ...when,
      interviewerIds: [],
    });
    expect(none.error?.issues[0]?.message).toBe("Aggiungi almeno un intervistatore");

    const duplicate = scheduleSessionSchema.safeParse({
      applicationPhaseId: "phase-1",
      ...when,
      interviewerIds: ["user-1", "user-1"],
    });
    expect(duplicate.error?.issues[0]?.message).toBe(
      "Un intervistatore è indicato più volte",
    );
  });

  it("refuses more than ten interviewers", () => {
    const result = scheduleSessionSchema.safeParse({
      applicationPhaseId: "phase-1",
      ...when,
      interviewerIds: Array.from({ length: 11 }, (_, i) => `user-${i}`),
    });
    expect(result.error?.issues[0]?.message).toBe("Al massimo 10 intervistatori");
  });

  it("accepts an empty or valid meeting link", () => {
    expect(
      scheduleSessionSchema.safeParse({
        applicationPhaseId: "phase-1",
        ...when,
        meetingUrl: "",
      }).success,
    ).toBe(true);
    expect(
      scheduleSessionSchema.safeParse({
        applicationPhaseId: "phase-1",
        ...when,
        meetingUrl: "not a url",
      }).error?.issues[0]?.message,
    ).toBe("Link della riunione non valido");
  });

  it("stores a link without the line breaks z.url() strips", () => {
    expect(
      scheduleSessionSchema.parse({
        applicationPhaseId: "phase-1",
        ...when,
        meetingUrl: "https://meet.example/a\r\nb",
      }).meetingUrl,
    ).toBe("https://meet.example/ab");
  });

  it("rejects a link with a space or a control character", () => {
    for (const meetingUrl of [
      "https://meet.example/a b",
      "https://meet.example/a\u0000",
    ]) {
      expect(
        scheduleSessionSchema.safeParse({
          applicationPhaseId: "phase-1",
          ...when,
          meetingUrl,
        }).error?.issues[0]?.message,
      ).toBe("Link della riunione non valido");
    }
  });
});

describe("rescheduleSessionSchema", () => {
  it("uses the session id instead of the application phase", () => {
    const parsed = rescheduleSessionSchema.parse({ sessionId: "sess-1", ...when });
    expect(parsed.sessionId).toBe("sess-1");
    expect(
      rescheduleSessionSchema.safeParse({ ...when }).success,
    ).toBe(false);
  });
});

describe("sessionIdSchema", () => {
  it("requires the id", () => {
    expect(sessionIdSchema.safeParse({}).success).toBe(false);
    expect(sessionIdSchema.parse({ sessionId: "sess-1" })).toEqual({
      sessionId: "sess-1",
    });
  });
});

describe("saveSessionQuestionsSchema", () => {
  it("accepts up to fifteen questions", () => {
    const parsed = saveSessionQuestionsSchema.parse({
      sessionId: "sess-1",
      questions: [{ text: "Perché hai scelto Node.js?", origin: "cv" }],
    });
    expect(parsed.questions).toHaveLength(1);
  });

  it("requires at least five characters and a known origin", () => {
    expect(
      saveSessionQuestionsSchema.safeParse({
        sessionId: "sess-1",
        questions: [{ text: "Ciao", origin: "cv" }],
      }).error?.issues[0]?.message,
    ).toBe("La domanda deve avere almeno 5 caratteri");

    expect(
      saveSessionQuestionsSchema.safeParse({
        sessionId: "sess-1",
        questions: [{ text: "Domanda valida", origin: "manual" }],
      }).success,
    ).toBe(true);
  });

  it("refuses more than fifteen questions", () => {
    const result = saveSessionQuestionsSchema.safeParse({
      sessionId: "sess-1",
      questions: Array.from({ length: 16 }, () => ({
        text: "Domanda valida",
        origin: "manual",
      })),
    });
    expect(result.error?.issues[0]?.message).toBe(
      "Al massimo 15 domande personalizzate",
    );
  });
});

describe("sessionFeedbackFormSchema", () => {
  it("accepts items, notes, outcome and practical information", () => {
    const parsed = saveSessionFeedbackSchema.parse({
      sessionId: "sess-1",
      items: [{ id: "item-1", checked: true, note: "Nota" }],
      notes: "Riscontro",
      exerciseOutcome: "positive",
      practicalInfo: { expectedCompensation: 40000, workMode: "hybrid" },
    });
    expect(parsed.exerciseOutcome).toBe("positive");
  });

  it("refuses an unknown exercise outcome", () => {
    const result = saveSessionFeedbackSchema.safeParse({
      sessionId: "sess-1",
      items: [],
      exerciseOutcome: "great",
    });
    expect(result.success).toBe(false);
  });

  it("refuses more than sixty items", () => {
    const result = saveSessionFeedbackSchema.safeParse({
      sessionId: "sess-1",
      items: Array.from({ length: 61 }, (_, i) => ({
        id: `item-${i}`,
        checked: false,
      })),
    });
    expect(result.success).toBe(false);
  });
});

describe("aiSessionQuestionsSchema", () => {
  it("accepts cv and resume_gap origins only", () => {
    expect(
      aiSessionQuestionsSchema.safeParse({
        questions: [{ text: "Domanda", origin: "cv", sourceRef: "riga 3" }],
      }).success,
    ).toBe(true);
    expect(
      aiSessionQuestionsSchema.safeParse({
        questions: [{ text: "Domanda", origin: "manual", sourceRef: "riga 3" }],
      }).success,
    ).toBe(false);
  });
});

describe("dictationRequestSchema", () => {
  it("requires a field name of at most 80 characters", () => {
    expect(dictationRequestSchema.safeParse({ field: "notes" }).success).toBe(
      true,
    );
    expect(dictationRequestSchema.safeParse({ field: "" }).success).toBe(false);
    expect(
      dictationRequestSchema.safeParse({ field: "x".repeat(81) }).success,
    ).toBe(false);
  });
});
