import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const advance = vi.hoisted(() => vi.fn(async () => ({ success: true })));
vi.mock("@/lib/actions/application-phases", () => ({
  advanceApplicationPhaseAction: advance,
  stopApplicationAction: vi.fn(),
}));
const confirmDialog = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/confirm-dialog", () => ({ confirmDialog }));

import { PhaseStopBody } from "@/components/applications/phase-stop-body";
import type { StoryPhase } from "@/lib/data/applications";

const session = {
  id: "s1",
  status: "no_show",
  scheduledAt: new Date("2026-12-10T09:00:00.000Z"),
  durationMinutes: 60,
  meetingUrl: null,
  interviewers: [],
  feedbacks: [],
  exerciseOutcomeSummary: [],
};
const phase = (overrides: object = {}) =>
  ({
    applicationPhaseId: "ap1",
    positionPhaseId: "p1",
    name: "Tecnico",
    status: "pending",
    outcome: null,
    reason: null,
    note: null,
    decidedAt: null,
    decidedByName: null,
    isPrepared: true,
    sessions: [],
    ...overrides,
  }) as unknown as StoryPhase;

const show = (props: Partial<Parameters<typeof PhaseStopBody>[0]> = {}) =>
  render(
    <PhaseStopBody
      applicationId="a1"
      positionId="pos1"
      applicationLabel="Elena Ricci · Dev"
      phase={phase()}
      current
      reasons={[]}
      viewerId="anna"
      ownerName={null}
      organizes
      nextPhaseName="Finale"
      engagementType="internal"
      {...props}
    />,
  );

beforeEach(() => vi.clearAllMocks());

describe("PhaseStopBody", () => {
  it("offers to plan only to who organizes", () => {
    const { unmount } = show();
    expect(screen.getByRole("link", { name: "Pianifica sessione" })).toBeInTheDocument();
    unmount();
    show({ ownerName: "Anna Conti", organizes: false });
    expect(screen.queryByRole("link", { name: "Pianifica sessione" })).toBeNull();
    expect(screen.getByText(/La sessione la pianifica Anna Conti/)).toBeInTheDocument();
  });

  it("says that the candidate did not show up", () => {
    show({ phase: phase({ sessions: [session] }) });
    expect(screen.getByText(/il candidato non si è presentato il 10 dic/)).toBeInTheDocument();
  });

  it("advances only after the confirmation, which says where the candidate goes", async () => {
    confirmDialog.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    show({ phase: phase({ status: "awaiting_decision" }) });
    const button = screen.getByRole("button", { name: "Avanti" });
    fireEvent.click(button);
    await waitFor(() => expect(confirmDialog).toHaveBeenCalledTimes(1));
    expect(advance).not.toHaveBeenCalled();
    expect(confirmDialog.mock.calls[0]![0].description).toContain("alla fase Finale");
    fireEvent.click(button);
    await waitFor(() => expect(advance).toHaveBeenCalledWith({ applicationPhaseId: "ap1" }));
  });
});
