import {
  ACTOR_BADGE_CLASS,
  ACTOR_TYPE_LABEL,
  ACTOR_TYPE_OPTIONS,
  EMAIL_VERIFIED_PRESENTATION,
  getEmailVerifiedPresentation,
  getUserStatusPresentation,
  USER_STATUS_PRESENTATION,
} from "@/components/users/user-presentation";
import { describe, expect, it } from "vitest";

describe("actor presentation", () => {
  it("labels the three actors in Italian", () => {
    expect(ACTOR_TYPE_LABEL).toEqual({
      owner: "Responsabile",
      interviewer: "Intervistatore",
      admin: "Amministratore",
    });
    expect(ACTOR_BADGE_CLASS.owner).toBe(
      "bg-secondary/10 text-secondary-foreground"
    );
    expect(ACTOR_BADGE_CLASS.interviewer).toBe(
      "bg-muted text-muted-foreground"
    );
    expect(ACTOR_BADGE_CLASS.admin).toBe("bg-primary/10 text-primary");
  });

  it("offers the actors in a fixed order", () => {
    expect(ACTOR_TYPE_OPTIONS).toEqual([
      { value: "owner", label: "Responsabile" },
      { value: "interviewer", label: "Intervistatore" },
      { value: "admin", label: "Amministratore" },
    ]);
  });

  it("defines a tint for every actor", () => {
    expect(Object.keys(ACTOR_BADGE_CLASS)).toEqual([
      "owner",
      "interviewer",
      "admin",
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
      USER_STATUS_PRESENTATION.active
    );
    expect(getUserStatusPresentation(true)).toBe(
      USER_STATUS_PRESENTATION.banned
    );
  });
});

describe("email verification presentation", () => {
  it("maps verified and unverified to label and tint", () => {
    expect(EMAIL_VERIFIED_PRESENTATION.verified).toEqual({
      label: "Verificata",
      className: "bg-success/10 text-success",
    });
    expect(EMAIL_VERIFIED_PRESENTATION.unverified).toEqual({
      label: "Da verificare",
      className: "bg-warning/10 text-warning",
    });
    expect(getEmailVerifiedPresentation(true)).toBe(
      EMAIL_VERIFIED_PRESENTATION.verified
    );
    expect(getEmailVerifiedPresentation(false)).toBe(
      EMAIL_VERIFIED_PRESENTATION.unverified
    );
  });
});
