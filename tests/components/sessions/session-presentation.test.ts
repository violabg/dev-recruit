import {
  compensationLabel,
  PREPARATION_ITEM_ORIGIN_LABEL,
  SESSION_FEEDBACK_STATUS_PRESENTATION,
  SESSION_STATUS_PRESENTATION,
  EXERCISE_OUTCOME_LABEL,
  EXERCISE_OUTCOME_TINT,
  groupSessionItems,
  phaseQuestionsLabel,
  SESSION_ITEM_GROUPS,
  sessionQuestionsLabel,
  WORK_MODE_LABEL,
} from "@/lib/presentation/session";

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
      live: "Aggiunta in sessione",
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

describe("session item groups", () => {
  it("titles the groups of a session in Italian", () => {
    expect(SESSION_ITEM_GROUPS).toEqual({
      checklist: "Da verificare",
      questions: "Da chiedere",
    });
    expect(phaseQuestionsLabel("Conoscitivo")).toBe(
      "Per tutti i candidati di Conoscitivo",
    );
    expect(sessionQuestionsLabel("Lorenzo")).toBe("Solo per Lorenzo");
  });

  it("splits the items by source and kind, keeping their order", () => {
    const a = { id: "a", source: "phase", kind: "checklist" } as const;
    const b = { id: "b", source: "phase", kind: "question" } as const;
    const c = { id: "c", source: "session", kind: "question" } as const;
    const d = { id: "d", source: "phase", kind: "checklist" } as const;
    const e = { id: "e", source: "session", kind: "checklist" } as const;
    const items = [a, b, c, d, e];

    const groups = groupSessionItems(items);

    expect(groups).toEqual({
      checklist: [a, d],
      phaseQuestions: [b],
      sessionQuestions: [c, e],
    });
    const grouped = [
      ...groups.checklist,
      ...groups.phaseQuestions,
      ...groups.sessionQuestions,
    ];
    expect(grouped).toHaveLength(items.length);
    for (const item of items) {
      expect(grouped.filter((row) => row === item)).toHaveLength(1);
    }
  });

  it("returns three empty groups for no items", () => {
    expect(groupSessionItems([])).toEqual({
      checklist: [],
      phaseQuestions: [],
      sessionQuestions: [],
    });
  });
});
