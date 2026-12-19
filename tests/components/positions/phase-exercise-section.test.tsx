import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actions/exercises", () => ({
  removeExerciseFromPhaseAction: vi.fn(),
}));

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => "/",
}));
vi.mock("@/components/ui/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/exercises/edit-exercise-form", () => ({
  EditExerciseForm: () => null,
}));

import { PhaseExerciseSection } from "@/components/positions/phase-exercise-section";
import { removeExerciseFromPhaseAction } from "@/lib/actions/exercises";
import { toast } from "@/components/ui/toast";

const renderSection = (exercise: { id: string; title: string } | null) =>
  render(
    <PhaseExerciseSection
      positionId="pos-1"
      positionPhaseId="phase-1"
      exercise={exercise}
      position={{
        id: "pos-1",
        title: "Frontend",
        experienceLevel: "senior",
        skills: ["React"],
      }}
      presetsPromise={Promise.resolve([])}
      favoriteQuestionsPromise={Promise.resolve([])}
      exercisesPromise={Promise.resolve([])}
    />,
  );

beforeEach(() => {
  vi.mocked(removeExerciseFromPhaseAction).mockReset();
  refresh.mockClear();
});

describe("PhaseExerciseSection: exercise of the phase", () => {
  it("offers to remove the exercise of the phase", () => {
    renderSection({ id: "exercise-1", title: "Test React" });

    expect(
      screen.getByRole("button", { name: "Rimuovi dalla fase" }),
    ).toBeTruthy();
    expect(screen.getByText("Test React")).toBeTruthy();
  });

  it("detaches the exercise after the confirmation and refreshes the page", async () => {
    vi.mocked(removeExerciseFromPhaseAction).mockResolvedValue({
      success: true,
      id: "exercise-1",
    } as never);
    renderSection({ id: "exercise-1", title: "Test React" });

    fireEvent.click(screen.getByRole("button", { name: "Rimuovi dalla fase" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Conferma" }),
    );

    await waitFor(() =>
      expect(removeExerciseFromPhaseAction).toHaveBeenCalledWith("exercise-1"),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Esercizio rimosso dalla fase",
      ),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the error and leaves the exercise in place", async () => {
    vi.mocked(removeExerciseFromPhaseAction).mockResolvedValue({
      success: false,
      error: "L'esercizio non è collegato a una fase.",
    } as never);
    renderSection({ id: "exercise-1", title: "Test React" });

    fireEvent.click(screen.getByRole("button", { name: "Rimuovi dalla fase" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Conferma" }),
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "L'esercizio non è collegato a una fase.",
      ),
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("offers the creation actions when the phase has no exercise", () => {
    renderSection(null);

    expect(
      screen.getByText("Nessun esercizio pratico collegato a questa fase."),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Crea un esercizio" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Copia un esercizio esistente" }),
    ).toBeTruthy();
  });
});
