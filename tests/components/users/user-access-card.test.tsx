import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UserAccessCard } from "@/components/users/user-access-card";
import type { UserDetail } from "@/lib/data/users";
import type { UserDeletionSummary } from "@/lib/services/user-deletion";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}));

const deleteUserActionMock = vi.fn();
vi.mock("@/lib/actions/users", () => ({
  banUserAction: vi.fn(),
  unbanUserAction: vi.fn(),
  setUserActorAction: vi.fn(),
  deleteUserAction: (...args: unknown[]) => deleteUserActionMock(...args),
}));

const USER: UserDetail = {
  id: "u-target",
  name: "Test Gmail",
  firstName: "Test",
  lastName: "Gmail",
  email: "test@gmail.com",
  actor: "owner",
  jobTitle: null,
  department: null,
  banned: false,
  banReason: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

const EMPTY_SUMMARY: UserDeletionSummary = {
  interviewRefs: {
    phaseInterviewers: 0,
    sessionInterviewers: 0,
    sessionFeedbacks: 0,
  },
  transferableRefs: {
    ownedPositions: 0,
    positions: 0,
    candidates: 0,
    exercises: 0,
    questions: 0,
    evaluations: 0,
  },
  totalInterviewRefs: 0,
  totalTransferableRefs: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("UserAccessCard delete flow", () => {
  it("blocks deletion when interview participations exist", async () => {
    render(
      <UserAccessCard
        user={USER}
        isSelf={false}
        deletionSummary={{
          ...EMPTY_SUMMARY,
          interviewRefs: {
            phaseInterviewers: 1,
            sessionInterviewers: 2,
            sessionFeedbacks: 1,
          },
          totalInterviewRefs: 4,
        }}
        reassignCandidates={[
          { id: "admin-1", name: "Paolo Admin", actor: "admin" },
        ]}
        defaultRecipientId="admin-1"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Elimina utente" }));
    expect(
      await screen.findByText(/partecipa a colloqui/i),
    ).toBeInTheDocument();
    expect(screen.getByText("1 fase predefinita")).toBeInTheDocument();
    expect(screen.getByText("2 sessioni di colloquio")).toBeInTheDocument();
    expect(screen.getByText("1 riscontro inviato")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /elimina$/i }),
    ).not.toBeInTheDocument();
  });

  it("transfers data to the selected recipient and redirects after deleting", async () => {
    deleteUserActionMock.mockResolvedValueOnce({
      success: true,
      deletedUserId: "u-target",
      reassignedToUserId: "admin-1",
    });

    render(
      <UserAccessCard
        user={USER}
        isSelf={false}
        deletionSummary={{
          ...EMPTY_SUMMARY,
          transferableRefs: {
            ownedPositions: 2,
            positions: 2,
            candidates: 0,
            exercises: 1,
            questions: 10,
            evaluations: 0,
          },
          totalTransferableRefs: 15,
        }}
        reassignCandidates={[
          { id: "int-1", name: "Marco Int", actor: "interviewer" },
          { id: "admin-1", name: "Paolo Admin", actor: "admin" },
        ]}
        defaultRecipientId="admin-1"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Elimina utente" }));
    const confirm = await screen.findByRole("button", {
      name: "Trasferisci ed elimina",
    });
    expect(confirm).toHaveAttribute(
      "data-agent-confirm",
      "Trasferire i dati ed eliminare definitivamente l'utente Test Gmail?",
    );

    await act(async () => {
      fireEvent.click(confirm);
    });

    await waitFor(() => {
      expect(deleteUserActionMock).toHaveBeenCalledWith("u-target", {
        reassignToUserId: "admin-1",
      });
      expect(pushMock).toHaveBeenCalledWith("/admin/users");
    });
  });

  it("deletes directly when the user has no references", async () => {
    deleteUserActionMock.mockResolvedValueOnce({
      success: true,
      deletedUserId: "u-target",
      reassignedToUserId: null,
    });

    render(
      <UserAccessCard
        user={USER}
        isSelf={false}
        deletionSummary={EMPTY_SUMMARY}
        reassignCandidates={[]}
        defaultRecipientId="admin-1"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Elimina utente" }));
    const confirm = await screen.findByRole("button", {
      name: "Conferma eliminazione",
    });
    expect(confirm).toHaveAttribute(
      "data-agent-confirm",
      "Eliminare definitivamente l'utente Test Gmail?",
    );

    await act(async () => {
      fireEvent.click(confirm);
    });

    await waitFor(() => {
      expect(deleteUserActionMock).toHaveBeenCalledWith("u-target", undefined);
      expect(pushMock).toHaveBeenCalledWith("/admin/users");
    });
  });
});
