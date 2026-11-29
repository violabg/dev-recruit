import { describe, expect, it } from "vitest";

import {
  actionCenterInputSchema,
  getApplicationInputSchema,
  getPhasePreparationInputSchema,
  getPositionInputSchema,
  getSchedulingOptionsInputSchema,
  getSessionInputSchema,
  listPositionsInputSchema,
  listSessionsInputSchema,
  openScheduleFormInputSchema,
  phasePreparationDraftInputSchema,
  publishDraftInputSchema,
} from "@/lib/schemas";

describe("MCP read tool input schemas", () => {
  it("action_center takes no argument: it reads the user's own actor", () => {
    expect(actionCenterInputSchema.parse({})).toEqual({});
  });

  it("list_positions defaults to every status, first page", () => {
    expect(listPositionsInputSchema.parse({})).toEqual({ status: "all", page: 1 });
  });

  it("list_positions refuses a long search, an unknown status and page 0", () => {
    expect(() => listPositionsInputSchema.parse({ search: "x".repeat(101) })).toThrow(
      "Ricerca di al massimo 100 caratteri",
    );
    expect(() => listPositionsInputSchema.parse({ status: "archived" })).toThrow();
    expect(() => listPositionsInputSchema.parse({ page: 0 })).toThrow("La pagina parte da 1");
  });

  it("get_application omits the CV by default", () => {
    expect(getApplicationInputSchema.parse({ applicationId: "app-1" })).toEqual({
      applicationId: "app-1",
      includeCv: false,
    });
  });

  it("id inputs refuse an empty id with the Italian message", () => {
    for (const [schema, key] of [
      [getPositionInputSchema, "positionId"],
      [getApplicationInputSchema, "applicationId"],
      [getSessionInputSchema, "sessionId"],
      [getPhasePreparationInputSchema, "positionPhaseId"],
      [getSchedulingOptionsInputSchema, "applicationPhaseId"],
    ] as const) {
      expect(() => schema.parse({ [key]: "" })).toThrow("L'ID è obbligatorio");
    }
  });

  it("list_sessions accepts ISO dates with offset only", () => {
    expect(listSessionsInputSchema.parse({})).toEqual({ mineOnly: false });
    expect(
      listSessionsInputSchema.parse({ from: "2026-11-21T09:00:00+01:00" }).from,
    ).toBe("2026-11-21T09:00:00+01:00");
    expect(() => listSessionsInputSchema.parse({ from: "domani" })).toThrow(
      "Data di inizio non valida",
    );
  });

  it("get_session omits the CV by default", () => {
    expect(getSessionInputSchema.parse({ sessionId: "sess-1" })).toEqual({
      sessionId: "sess-1",
      includeCv: false,
    });
  });
});

describe("MCP draft tool input schemas", () => {
  it("publish_draft accepts only a position", () => {
    expect(publishDraftInputSchema.parse({ kind: "position", id: "pos-1" })).toEqual({
      kind: "position",
      id: "pos-1",
    });
    expect(() => publishDraftInputSchema.parse({ kind: "kit", id: "x" })).toThrow(
      "Tipo di bozza non valido",
    );
  });

  it("propose_phase_preparation needs at least one item, without an origin", () => {
    expect(
      phasePreparationDraftInputSchema.parse({
        positionPhaseId: "ph-1",
        items: [{ kind: "checklist", text: "Conosce gli stream" }],
      }),
    ).toEqual({
      positionPhaseId: "ph-1",
      items: [{ kind: "checklist", text: "Conosce gli stream" }],
    });
    expect(() =>
      phasePreparationDraftInputSchema.parse({ positionPhaseId: "ph-1", items: [] }),
    ).toThrow();
  });

  it("open_schedule_form needs only the application phase", () => {
    expect(openScheduleFormInputSchema.parse({ applicationPhaseId: "ap-1" })).toEqual({
      applicationPhaseId: "ap-1",
    });
    expect(() =>
      openScheduleFormInputSchema.parse({ applicationPhaseId: "ap-1", scheduledAt: "domani" }),
    ).toThrow("Data e ora non valide");
  });
});
