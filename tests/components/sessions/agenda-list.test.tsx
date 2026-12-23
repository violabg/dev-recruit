import { AgendaList } from "@/components/sessions/agenda-list";
import type { AgendaSession } from "@/lib/data/sessions";
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

const session = (id: string, scheduledAt: string) =>
  ({
    sessionId: id,
    status: "scheduled",
    candidateName: id,
    positionTitle: "Backend",
    phaseName: "Tecnico",
    scheduledAt: new Date(scheduledAt),
    durationMinutes: 60,
    interviewers: [{ userId: "m", name: "Marco" }],
    ownerId: "o",
    ownerName: "Anna",
  }) as unknown as AgendaSession;

it("puts the sessions nobody started first, apart from their day", () => {
  render(
    <AgendaList
      now={new Date("2026-12-23T12:00:00Z")}
      viewerId="m"
      sessions={[
        session("Oggi pomeriggio", "2026-12-23T15:00:00Z"),
        session("Oggi mattina", "2026-12-23T08:00:00Z"),
      ]}
    />,
  );
  expect(screen.getAllByText("Da chiudere")).toHaveLength(2);
  const names = screen
    .getAllByRole("link", { name: /Backend/ })
    .map((link) => link.textContent);
  expect(names).toEqual(["Oggi mattina · Backend", "Oggi pomeriggio · Backend"]);
  expect(screen.getByText("Oggi")).toBeInTheDocument();
});

it("shows no overdue group when nothing is late", () => {
  render(
    <AgendaList
      now={new Date("2026-12-23T12:00:00Z")}
      viewerId="m"
      sessions={[session("Alice", "2026-12-23T15:00:00Z")]}
    />,
  );
  expect(screen.queryByText("Da chiudere")).not.toBeInTheDocument();
});
