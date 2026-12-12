import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actions/exercises", () => ({
  upsertExerciseAction: vi.fn(),
}));

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import {
  AddExistingExercisesDialog,
  type ExerciseCopyOption,
} from "@/components/positions/add-existing-exercises-dialog";
import { upsertExerciseAction } from "@/lib/actions/exercises";
import { mockOpenQuestion } from "@/tests/mocks";
import { toast } from "@/components/ui/toast";

const openQuestion = mockOpenQuestion();

const options: ExerciseCopyOption[] = [
  {
    id: "exercise-own",
    title: "Exercise della posizione",
    timeLimit: 20,
    createdAt: new Date("2026-03-01T00:00:00Z"),
    questionCount: 1,
    questionTypes: ["open_question"],
    position: {
      id: "pos-1",
      title: "Frontend",
      experienceLevel: "senior",
      status: "open",
    },
    questions: [{ ...openQuestion, dbId: "q-own", isFavorite: true }],
  },
  {
    id: "exercise-react",
    title: "Exercise React",
    timeLimit: 30,
    createdAt: new Date("2026-02-01T00:00:00Z"),
    questionCount: 1,
    questionTypes: ["open_question"],
    position: {
      id: "pos-2",
      title: "Fullstack",
      experienceLevel: "mid",
      status: "open",
    },
    questions: [{ ...openQuestion, dbId: "q-react", isFavorite: false }],
  },
  {
    id: "exercise-node",
    title: "Exercise Node",
    timeLimit: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    questionCount: 1,
    questionTypes: ["open_question"],
    position: {
      id: "pos-3",
      title: "Backend",
      experienceLevel: "junior",
      status: "closed",
    },
    questions: [{ ...openQuestion, dbId: "q-node", isFavorite: true }],
  },
];

const renderDialog = () =>
  render(
    <AddExistingExercisesDialog
      positionPhaseId="phase-1"
      exercisesPromise={Promise.resolve(options)}
      positionExerciseTitles={["Exercise della posizione"]}
    />,
  );

/** Opens the dialog and waits for the promise to resolve */
const openDialog = async () => {
  renderDialog();
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Copia un esercizio esistente" }),
    );
  });
  expect(await screen.findByText("3 esercizi")).toBeTruthy();
};

/** Opens the dropdown and picks the exercise with this title */
const pickExercise = async (title: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("combobox", { name: "Esercizio" }));
  });
  const item = await screen.findByRole("option", {
    name: new RegExp(title),
  });
  await act(async () => {
    fireEvent.pointerDown(item);
    fireEvent.mouseDown(item);
    fireEvent.pointerUp(item);
    fireEvent.mouseUp(item);
    fireEvent.click(item);
  });
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Aggiungi" }).hasAttribute("disabled"),
    ).toBe(false),
  );
};

beforeEach(() => {
  vi.mocked(upsertExerciseAction).mockReset();
  refresh.mockClear();
});

describe("AddExistingExercisesDialog", () => {
  it("renders an enabled trigger", () => {
    renderDialog();

    const trigger = screen.getByRole("button", {
      name: "Copia un esercizio esistente",
    });
    expect(trigger.hasAttribute("disabled")).toBe(false);
  });

  it("offers every exercise of the library, marking a title already on the position", async () => {
    await openDialog();

    expect(screen.getByText("Copia un esercizio esistente", { selector: "h2" }))
      .toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("combobox", { name: "Esercizio" }));
    });

    expect(
      await screen.findByRole("option", { name: /Exercise React/ }),
    ).toBeTruthy();
    expect(screen.getByRole("option", { name: /Exercise Node/ })).toBeTruthy();
    expect(
      screen.getByRole("option", { name: /Exercise della posizione/ }),
    ).toBeTruthy();
    expect(
      screen.getByText("Titolo già presente in questa posizione"),
    ).toBeTruthy();
  });

  it("narrows the list when searching by title", async () => {
    await openDialog();

    fireEvent.change(screen.getByLabelText("Cerca"), {
      target: { value: "react" },
    });

    expect(await screen.findByText("1 esercizio")).toBeTruthy();
  });

  it("narrows the list by question type", async () => {
    await openDialog();

    fireEvent.click(screen.getByRole("checkbox", { name: "Aperta" }));

    expect(await screen.findByText("3 esercizi")).toBeTruthy();
  });

  it("keeps the confirm button disabled until an exercise is selected", async () => {
    await openDialog();

    const confirm = screen.getByRole("button", { name: "Aggiungi" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
  });

  it("copies the chosen exercise into the phase and refreshes the page", async () => {
    vi.mocked(upsertExerciseAction).mockResolvedValue({
      success: true,
      id: "new-exercise",
    } as never);
    await openDialog();
    await pickExercise("Exercise React");

    fireEvent.click(screen.getByRole("button", { name: "Aggiungi" }));

    await waitFor(() =>
      expect(upsertExerciseAction).toHaveBeenCalledWith({
        title: "Exercise React",
        positionPhaseId: "phase-1",
        timeLimit: 30,
        questions: [openQuestion],
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Esercizio aggiunto alla fase",
      ),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the error and keeps the dialog open with the selection", async () => {
    vi.mocked(upsertExerciseAction).mockResolvedValue({
      success: false,
      error: "La fase è obbligatoria per creare un esercizio",
    } as never);
    await openDialog();
    await pickExercise("Exercise Node");

    fireEvent.click(screen.getByRole("button", { name: "Aggiungi" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "La fase è obbligatoria per creare un esercizio",
      ),
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByText("Copia un esercizio esistente", { selector: "h2" }))
      .toBeTruthy();
    expect(screen.getByRole("button", { name: "Aggiungi" })).toBeTruthy();
  });

  it("copies a single exercise: choosing another one replaces the choice", async () => {
    vi.mocked(upsertExerciseAction).mockResolvedValue({
      success: true,
      id: "new-exercise",
    } as never);
    await openDialog();
    await pickExercise("Exercise React");
    await pickExercise("Exercise Node");

    fireEvent.click(screen.getByRole("button", { name: "Aggiungi" }));

    await waitFor(() =>
      expect(upsertExerciseAction).toHaveBeenCalledTimes(1),
    );
    expect(upsertExerciseAction).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Exercise Node" }),
    );
  });
});
