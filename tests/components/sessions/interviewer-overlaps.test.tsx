import { render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";

const find = vi.hoisted(() => vi.fn());
vi.mock("@/lib/actions/sessions", () => ({ findInterviewerOverlapsAction: find }));
vi.mock("@/components/users/directory-user-picker", () => ({ DirectoryUsersField: () => null }));

import { SessionWhenFields } from "@/components/sessions/session-when-fields";

function Form({ scheduledAt }: { scheduledAt: string }) {
  const form = useForm({
    values: { scheduledAt, durationMinutes: 60, meetingUrl: "", interviewerIds: ["marco"] },
  });
  return (
    <SessionWhenFields
      control={form.control}
      errors={form.formState.errors}
      users={[]}
      sessionId="s-me"
    />
  );
}

beforeEach(() => vi.clearAllMocks());

describe("overlap warning", () => {
  it("says who is busy and when, for the values on screen", async () => {
    find.mockResolvedValue({
      success: true,
      overlaps: [
        { key: "s1-marco", name: "Marco Neri", scheduledAt: new Date("2026-12-28T09:00:00.000Z"), endsAt: new Date("2026-12-28T10:00:00.000Z") },
      ],
    });
    render(<Form scheduledAt="2026-12-28T10:30" />);
    expect(await screen.findByText(/Marco Neri ha già una sessione il 28 dic dalle 10:00 alle 11:00/)).toBeInTheDocument();
    expect(find).toHaveBeenCalledTimes(1);
    expect(find.mock.calls[0]![0]).toMatchObject({ sessionId: "s-me", durationMinutes: 60, interviewerIds: ["marco"] });
  });

  it("looks nothing up until a date is chosen", async () => {
    render(<Form scheduledAt="" />);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(find).not.toHaveBeenCalled();
  });
});
