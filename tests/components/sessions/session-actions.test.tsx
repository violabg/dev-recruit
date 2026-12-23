import {
  SessionSecondaryActions,
  SessionStatusLine,
} from "@/components/sessions/session-actions";
import type { SessionPreparationView } from "@/lib/data/sessions";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/actions/sessions", () => ({
  startSessionAction: vi.fn(),
  completeSessionAction: vi.fn(),
  cancelSessionAction: vi.fn(),
  markSessionNoShowAction: vi.fn(),
}));

const session = (status: SessionPreparationView["status"]) =>
  ({
    id: "s",
    status,
    phase: { id: "p", name: "Tecnico" },
    position: { id: "pos", title: "Backend" },
    scheduledAt: new Date("2026-12-28T10:00:00Z"),
    durationMinutes: 60,
    meetingUrl: null,
    sequence: 0,
    interviewers: [{ userId: "marco", name: "Marco" }],
  }) as unknown as SessionPreparationView;

const line = (
  status: SessionPreparationView["status"],
  viewer: { isInterviewer: boolean; conducts: boolean; sent?: boolean },
) =>
  render(
    <SessionStatusLine
      session={session(status)}
      isInterviewer={viewer.isInterviewer}
      conducts={viewer.conducts}
      myFeedbackSubmitted={viewer.sent ?? false}
    />,
  );

it("offers the start only to who conducts the session", () => {
  const { unmount } = line("scheduled", { isInterviewer: true, conducts: true });
  expect(screen.getByRole("button", { name: "Inizia la sessione" })).toBeEnabled();
  unmount();
  line("scheduled", { isInterviewer: false, conducts: false });
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByText("Sessione pianificata")).toBeInTheDocument();
});

it("asks for the feedback until it is sent", () => {
  const { unmount } = line("completed", { isInterviewer: true, conducts: true });
  expect(screen.getByRole("link", { name: "Scrivi i riscontri" })).toBeInTheDocument();
  unmount();
  line("completed", { isInterviewer: true, conducts: true, sent: true });
  expect(screen.getByRole("link", { name: "Vedi i riscontri" })).toBeInTheDocument();
});

it("leaves the cancellation to the responsible and the no-show to the panel too", () => {
  const { unmount } = render(
    <SessionSecondaryActions session={session("scheduled")} conducts organizes={false} />,
  );
  expect(screen.getByRole("button", { name: "Non presentato" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Annulla sessione" })).not.toBeInTheDocument();
  unmount();
  render(
    <SessionSecondaryActions session={session("scheduled")} conducts={false} organizes />,
  );
  expect(screen.getByRole("button", { name: "Annulla sessione" })).toBeInTheDocument();
});

it("keeps only the invite once the session is running, and nothing after", () => {
  const { container, unmount } = render(
    <SessionSecondaryActions session={session("in_progress")} conducts organizes />,
  );
  expect(container.querySelectorAll("button")).toHaveLength(2);
  unmount();
  const after = render(
    <SessionSecondaryActions session={session("completed")} conducts organizes />,
  );
  expect(after.container).toBeEmptyDOMElement();
});
