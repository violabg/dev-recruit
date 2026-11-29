import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actions/quizzes", () => ({
  upsertQuizAction: vi.fn(),
}));

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import {
  AddExistingQuizzesDialog,
  type QuizCopyOption,
} from "@/components/positions/add-existing-quizzes-dialog";
import { upsertQuizAction } from "@/lib/actions/quizzes";
import { mockOpenQuestion } from "@/tests/mocks";
import { toast } from "sonner";

const openQuestion = mockOpenQuestion();

const options: QuizCopyOption[] = [
  {
    id: "quiz-own",
    title: "Quiz della posizione",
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
    id: "quiz-react",
    title: "Quiz React",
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
    id: "quiz-node",
    title: "Quiz Node",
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
    <AddExistingQuizzesDialog
      positionPhaseId="phase-1"
      quizzesPromise={Promise.resolve(options)}
      positionQuizTitles={["Quiz della posizione"]}
    />,
  );

/** Opens the dialog and waits for the promise to resolve */
const openDialog = async () => {
  renderDialog();
  fireEvent.click(
    screen.getByRole("button", { name: "Copia un test esistente" }),
  );
  expect(await screen.findByText("3 test")).toBeTruthy();
};

/** Opens the dropdown and picks the quiz with this title */
const pickQuiz = async (title: string) => {
  const input = screen.getByRole("combobox", { name: "Seleziona test" });
  await act(async () => {
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
  });
  const item = await screen.findByRole("option", {
    name: new RegExp(title),
  });
  await act(async () => {
    fireEvent.click(item);
  });
  // The open popup hides the rest of the dialog: close it
  await act(async () => {
    fireEvent.keyDown(input, { key: "Escape" });
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Aggiungi (1)" })).toBeTruthy(),
  );
};

beforeEach(() => {
  vi.mocked(upsertQuizAction).mockReset();
  refresh.mockClear();
});

describe("AddExistingQuizzesDialog", () => {
  it("renders an enabled trigger", () => {
    renderDialog();

    const trigger = screen.getByRole("button", {
      name: "Copia un test esistente",
    });
    expect(trigger.hasAttribute("disabled")).toBe(false);
  });

  it("offers every quiz of the library, marking a title already on the position", async () => {
    await openDialog();

    expect(screen.getByText("Copia un test esistente", { selector: "h2" }))
      .toBeTruthy();
    const input = screen.getByRole("combobox", { name: "Seleziona test" });
    await act(async () => {
      fireEvent.click(input);
      fireEvent.keyDown(input, { key: "ArrowDown" });
    });

    expect(
      await screen.findByRole("option", { name: /Quiz React/ }),
    ).toBeTruthy();
    expect(screen.getByRole("option", { name: /Quiz Node/ })).toBeTruthy();
    expect(
      screen.getByRole("option", { name: /Quiz della posizione/ }),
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

    expect(await screen.findByText("1 test")).toBeTruthy();
  });

  it("narrows the list by question type", async () => {
    await openDialog();

    fireEvent.click(screen.getByRole("checkbox", { name: "Aperta" }));

    expect(await screen.findByText("3 test")).toBeTruthy();
  });

  it("keeps the confirm button disabled until a quiz is selected", async () => {
    await openDialog();

    const confirm = screen.getByRole("button", { name: "Aggiungi (0)" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
  });

  it("copies the chosen test into the phase and refreshes the page", async () => {
    vi.mocked(upsertQuizAction).mockResolvedValue({
      success: true,
      id: "new-quiz",
    } as never);
    await openDialog();
    await pickQuiz("Quiz React");

    fireEvent.click(screen.getByRole("button", { name: "Aggiungi (1)" }));

    await waitFor(() =>
      expect(upsertQuizAction).toHaveBeenCalledWith({
        title: "Quiz React",
        positionPhaseId: "phase-1",
        timeLimit: 30,
        questions: [openQuestion],
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "1 test aggiunto alla fase",
      ),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the error and keeps the dialog open with the selection", async () => {
    vi.mocked(upsertQuizAction).mockResolvedValue({
      success: false,
      error: "La fase è obbligatoria per creare un test",
    } as never);
    await openDialog();
    await pickQuiz("Quiz Node");

    fireEvent.click(screen.getByRole("button", { name: "Aggiungi (1)" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "La fase è obbligatoria per creare un test",
      ),
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByText("Copia un test esistente", { selector: "h2" }))
      .toBeTruthy();
    expect(screen.getByRole("button", { name: "Aggiungi (1)" })).toBeTruthy();
  });
});
