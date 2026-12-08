import { describe, expect, it } from "vitest";
import { nextTurn, type TurnInput } from "@/lib/utils/next-turn";

const owner = { id: "owner", name: "Anna Conti" };
const marco = { id: "marco", name: "Marco Rossi" };
const giulia = { id: "giulia", name: "Giulia Bianchi" };

const inPhase = (
  status: NonNullable<TurnInput["currentPhase"]>["status"],
  sessions: NonNullable<TurnInput["currentPhase"]>["sessions"] = [],
): TurnInput => ({
  stage: "in_phases",
  owner,
  currentPhase: { status, sessions },
  finalPending: false,
  hasPhases: true,
});

describe("nextTurn", () => {
  it("gives the triage to the responsible", () => {
    expect(
      nextTurn({
        stage: "triage",
        owner,
        currentPhase: null,
        finalPending: false,
        hasPhases: true,
      }),
    ).toEqual({ people: [owner], action: "triage" });
  });

  it("asks the responsible to add the phases of a position without a path", () => {
    expect(
      nextTurn({
        stage: "triage",
        owner,
        currentPhase: null,
        finalPending: false,
        hasPhases: false,
      }),
    ).toEqual({ people: [owner], action: "aggiungere le fasi" });
  });

  it("has no turn on a closed application", () => {
    for (const stage of ["hired", "engaged", "rejected"] as const) {
      expect(
        nextTurn({
          stage,
          owner,
          currentPhase: null,
          finalPending: false,
          hasPhases: true,
        }),
      ).toBeNull();
    }
  });

  it("asks the responsible to schedule a phase without sessions", () => {
    expect(nextTurn(inPhase("pending"))).toEqual({
      people: [owner],
      action: "pianificare la sessione",
    });
  });

  it("gives an active session to its interviewers", () => {
    expect(
      nextTurn(
        inPhase("session_planned", [
          { status: "scheduled", interviewers: [marco, giulia], submittedIds: [] },
        ]),
      ),
    ).toEqual({ people: [marco, giulia], action: "sessione" });
  });

  it("names only the interviewers still owing feedback", () => {
    expect(
      nextTurn(
        inPhase("pending", [
          {
            status: "completed",
            interviewers: [marco, giulia],
            submittedIds: ["giulia"],
          },
        ]),
      ),
    ).toEqual({ people: [marco], action: "riscontro" });
  });

  it("returns to the responsible after a cancelled session", () => {
    expect(
      nextTurn(
        inPhase("pending", [
          { status: "cancelled", interviewers: [marco], submittedIds: [] },
        ]),
      ),
    ).toEqual({ people: [owner], action: "pianificare la sessione" });
  });

  it("gives avanti/stop and the final decision to the responsible", () => {
    expect(nextTurn(inPhase("awaiting_decision"))).toEqual({
      people: [owner],
      action: "avanti o stop",
    });
    expect(
      nextTurn({ ...inPhase("advanced"), finalPending: true }),
    ).toEqual({ people: [owner], action: "decisione finale" });
  });
});
