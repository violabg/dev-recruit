import {
  ACTOR_TYPE_LABEL,
  ACTOR_TYPE_OPTIONS,
  getUserStatusPresentation,
  USER_STATUS_PRESENTATION,
} from "@/lib/presentation/user";
import { describe, expect, it } from "vitest";

describe("actor presentation", () => {
  it("labels the three actors in Italian", () => {
    expect(ACTOR_TYPE_LABEL).toEqual({
      owner: "Responsabile",
      interviewer: "Intervistatore",
      admin: "Amministratore",
    });
  });

  it("offers the actors in a fixed order", () => {
    expect(ACTOR_TYPE_OPTIONS).toEqual([
      { value: "owner", label: "Responsabile" },
      { value: "interviewer", label: "Intervistatore" },
      { value: "admin", label: "Amministratore" },
    ]);
  });
});

describe("user status presentation", () => {
  it("maps active and banned to label and tint", () => {
    expect(USER_STATUS_PRESENTATION.active).toEqual({
      label: "Attivo",
      className: "bg-success/10 text-success",
    });
    expect(USER_STATUS_PRESENTATION.banned).toEqual({
      label: "Bloccato",
      className: "bg-destructive/10 text-destructive",
    });
    expect(getUserStatusPresentation(false)).toBe(
      USER_STATUS_PRESENTATION.active,
    );
    expect(getUserStatusPresentation(true)).toBe(
      USER_STATUS_PRESENTATION.banned,
    );
  });
});
