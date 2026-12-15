import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actions/text-rewrite", () => ({ rewriteTextAction: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

import { appendDictation } from "@/components/notes/note-actions";
import { RewriteButton } from "@/components/notes/rewrite-button";
import { toast } from "@/components/ui/toast";
import { rewriteTextAction } from "@/lib/actions/text-rewrite";

function Field({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <textarea
        aria-label="Nota"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <RewriteButton value={value} onChange={setValue} />
    </>
  );
}

const button = () => screen.getByRole("button", { name: /Riscrivi con AI/ });
const note = () => screen.getByLabelText("Nota") as HTMLTextAreaElement;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(rewriteTextAction).mockResolvedValue({
    success: true,
    text: "Testo riscritto.",
  });
});

describe("RewriteButton", () => {
  it("is disabled while the text is empty", () => {
    render(<Field initial="  " />);
    expect(button()).toBeDisabled();
  });

  it("replaces the text, and Annulla brings the original back", async () => {
    render(<Field initial="ehm testo" />);

    fireEvent.click(button());

    await waitFor(() => expect(note().value).toBe("Testo riscritto."));
    expect(rewriteTextAction).toHaveBeenCalledWith({ text: "ehm testo" });

    const options = vi.mocked(toast.success).mock.calls[0][1] as unknown as {
      action: { onAction: () => void };
    };
    options.action.onAction();
    await waitFor(() => expect(note().value).toBe("ehm testo"));
  });

  it("keeps what was typed while the rewrite was running", async () => {
    let resolve!: (value: { success: true; text: string }) => void;
    vi.mocked(rewriteTextAction).mockReturnValue(
      new Promise((done) => (resolve = done)),
    );
    render(<Field initial="primo" />);

    fireEvent.click(button());
    fireEvent.change(note(), { target: { value: "primo secondo" } });
    resolve({ success: true, text: "Primo." });

    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(note().value).toBe("primo secondo");
  });

  it("shows the error and keeps the text when the rewrite fails", async () => {
    vi.mocked(rewriteTextAction).mockResolvedValue({
      success: false,
      error: "Servizio AI non disponibile",
    });
    render(<Field initial="testo" />);

    fireEvent.click(button());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Servizio AI non disponibile"),
    );
    expect(note().value).toBe("testo");
  });
});

describe("appendDictation", () => {
  it("joins dictated text with one space", () => {
    expect(appendDictation("Prima frase. ", " seconda")).toBe(
      "Prima frase. seconda",
    );
    expect(appendDictation("", " dettato ")).toBe("dettato");
    expect(appendDictation("resta", "  ")).toBe("resta");
  });
});
