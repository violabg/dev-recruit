import { ApplicationBoard } from "@/components/applications/application-board";
import type { ApplicationCard } from "@/lib/data/applications";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

const phases: PositionPhaseRow[] = [
  {
    id: "phase-1",
    positionId: "pos-1",
    name: "Tecnico",
    type: "technical",
    order: 1,
    isPrepared: true,
    checklistCount: 2,
    questionCount: 1,
    hasExercise: false,
    interviewerNames: ["Marco Rossi"],
  },
];

const card = (overrides: Partial<ApplicationCard> = {}): ApplicationCard => ({
  applicationId: "app-1",
  candidateId: "cand-1",
  candidateName: "Elena Ricci",
  stage: "in_phases",
  currentPhase: {
    applicationPhaseId: "ap-1",
    positionPhaseId: "phase-1",
    status: "session_planned",
  },
  finalPending: false,
  turn: {
    people: [{ id: "user-1", name: "Anna Conti" }],
    action: "riscontro",
  },
  doNotContact: false,
  createdAt: new Date("2026-11-18T10:00:00.000Z"),
  ...overrides,
});

describe("ApplicationBoard", () => {
  it("shows the action alongside Tocca a te and labels awaiting feedback", () => {
    render(
      <ApplicationBoard
        positionId="pos-1"
        applications={[card()]}
        phases={phases}
        waitingIds={new Set(["app-1"])}
        viewerId="user-1"
      />,
    );

    expect(screen.getByText("Tocca a te")).toBeInTheDocument();
    expect(screen.getByText("riscontro")).toBeInTheDocument();
    expect(screen.getByText("In attesa dei riscontri")).toBeInTheDocument();
  });

  it("labels a card waiting for the final decision", () => {
    render(
      <ApplicationBoard
        positionId="pos-1"
        applications={[
          card({
            currentPhase: {
              applicationPhaseId: "ap-1",
              positionPhaseId: "phase-1",
              status: "advanced",
            },
            finalPending: true,
            turn: {
              people: [{ id: "user-1", name: "Anna Conti" }],
              action: "decisione finale",
            },
          }),
        ]}
        phases={phases}
        waitingIds={new Set(["app-1"])}
        viewerId="user-1"
      />,
    );

    expect(screen.getByText("Decisione finale")).toBeInTheDocument();
    expect(screen.getByText("decisione finale")).toBeInTheDocument();
  });

  it("explains draft and closed empty states", () => {
    const { rerender } = render(
      <ApplicationBoard
        positionId="pos-1"
        applications={[]}
        phases={phases}
        waitingIds={new Set()}
        viewerId="user-1"
        positionStatus="draft"
      />,
    );
    expect(screen.getByText(/La posizione è in bozza/)).toBeInTheDocument();

    rerender(
      <ApplicationBoard
        positionId="pos-1"
        applications={[]}
        phases={phases}
        waitingIds={new Set()}
        viewerId="user-1"
        positionStatus="closed"
      />,
    );
    expect(screen.getByText(/La posizione è chiusa/)).toBeInTheDocument();
  });

  it("shows the final stage label on closed cards instead of the last phase status", () => {
    render(
      <ApplicationBoard
        positionId="pos-1"
        applications={[
          card({
            applicationId: "app-hired",
            candidateName: "Matteo Landi",
            stage: "hired",
            currentPhase: {
              applicationPhaseId: "ap-hired",
              positionPhaseId: "phase-1",
              status: "advanced",
            },
            turn: null,
          }),
          card({
            applicationId: "app-rejected",
            candidateName: "Elena Neri",
            stage: "rejected",
            currentPhase: {
              applicationPhaseId: "ap-rejected",
              positionPhaseId: "phase-1",
              status: "stopped",
            },
            turn: null,
          }),
        ]}
        phases={phases}
        waitingIds={new Set()}
        viewerId="user-1"
      />,
    );

    expect(screen.getByText("Assunzione")).toBeInTheDocument();
    expect(screen.queryByText("Avanti")).not.toBeInTheDocument();
    expect(screen.getByText("Non prosegue")).toBeInTheDocument();
  });
});
