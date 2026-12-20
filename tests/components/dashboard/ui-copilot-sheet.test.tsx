import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UiCopilotSheet } from "@/components/dashboard/ui-copilot-sheet";
import { UiSdkAgent } from "@/components/ui-sdk-agent";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";

const mockPathname = vi.hoisted(() => ({
  current: "/dashboard/positions/hr-demo-backend",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => mockPathname.current,
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => ({
    messages: [],
    setMessages: vi.fn(),
    sendMessage: vi.fn(),
    status: "ready",
    error: undefined,
    stop: vi.fn(),
    regenerate: vi.fn(),
    clearError: vi.fn(),
    addToolOutput: vi.fn(),
  }),
}));

function installTopLayerTracker() {
  const stack: Element[] = [];
  const origShow = HTMLElement.prototype.showPopover;
  const origHide = HTMLElement.prototype.hidePopover;
  const origMatches = Element.prototype.matches;
  const origPopoverDesc = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "popover",
  );

  Object.defineProperty(HTMLElement.prototype, "popover", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("popover");
    },
    set(this: HTMLElement, value: string | null) {
      if (value === null) this.removeAttribute("popover");
      else this.setAttribute("popover", value);
    },
  });

  HTMLElement.prototype.showPopover = function showPopover(this: HTMLElement) {
    const idx = stack.indexOf(this);
    if (idx !== -1) stack.splice(idx, 1);
    stack.push(this);
    queueMicrotask(() => {
      const ev = new Event("toggle", { bubbles: false });
      Object.defineProperty(ev, "oldState", { value: "closed" });
      Object.defineProperty(ev, "newState", { value: "open" });
      this.dispatchEvent(ev);
    });
  };

  HTMLElement.prototype.hidePopover = function hidePopover(this: HTMLElement) {
    const idx = stack.indexOf(this);
    if (idx !== -1) stack.splice(idx, 1);
    queueMicrotask(() => {
      const ev = new Event("toggle", { bubbles: false });
      Object.defineProperty(ev, "oldState", { value: "open" });
      Object.defineProperty(ev, "newState", { value: "closed" });
      this.dispatchEvent(ev);
    });
  };

  Element.prototype.matches = function matches(
    this: Element,
    selector: string,
  ) {
    if (selector === ":popover-open") {
      return stack.includes(this);
    }
    return origMatches.call(this, selector);
  } as typeof Element.prototype.matches;

  return {
    stack,
    restore: () => {
      HTMLElement.prototype.showPopover = origShow;
      HTMLElement.prototype.hidePopover = origHide;
      Element.prototype.matches = origMatches;
      if (origPopoverDesc) {
        Object.defineProperty(
          HTMLElement.prototype,
          "popover",
          origPopoverDesc,
        );
      } else {
        delete (HTMLElement.prototype as { popover?: unknown }).popover;
      }
    },
  };
}

function CopilotWithModalHarness() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");

  return (
    <div>
      <UiSdkAgent />
      <UiCopilotSheet viewer="user-1:owner" />
      <label htmlFor="pos-title">Titolo posizione</label>
      <Input
        id="pos-title"
        value={title}
        onValueChange={setTitle}
      />
      <label htmlFor="pos-notes">Note interne</label>
      <Input
        id="pos-notes"
        value={notes}
        onValueChange={setNotes}
      />
      <button type="button" onClick={() => setDialogOpen(true)}>
        Genera esercizio
      </button>
      <Button
        type="button"
        data-agent-confirm="Confermare l'azione sensibile?"
      >
        Azione sensibile
      </Button>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Genera esercizio con AI</DialogTitle>
            <DialogDescription>Configura la generazione</DialogDescription>
          </DialogHeader>
          <button type="button">Azione nel modale</button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

describe("UiCopilotSheet top-layer stacking", () => {
  let tracker: ReturnType<typeof installTopLayerTracker>;

  beforeEach(() => {
    tracker = installTopLayerTracker();
  });

  afterEach(() => {
    tracker.restore();
    mockPathname.current = "/dashboard/positions/hr-demo-backend";
    vi.clearAllMocks();
  });

  it("stays above a modal dialog in the top layer, remains interactive, and does not dismiss the dialog", async () => {
    render(<CopilotWithModalHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Assistente AI" }));
    const aside = await screen.findByRole("complementary", {
      name: "Assistente AI",
    });
    const persistentWrapper = aside.parentElement!;
    expect(persistentWrapper.getAttribute("popover")).toBe("manual");
    expect(tracker.stack).toContain(persistentWrapper);

    fireEvent.click(screen.getByRole("button", { name: "Genera esercizio" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Genera esercizio con AI",
    });

    await waitFor(() => {
      const dialogIndex = tracker.stack.indexOf(dialog);
      const assistantIndex = tracker.stack.indexOf(persistentWrapper);
      expect(dialogIndex).toBeGreaterThanOrEqual(0);
      expect(assistantIndex).toBeGreaterThan(dialogIndex);
    });

    expect(persistentWrapper.hasAttribute("inert")).toBe(false);
    expect(aside.hasAttribute("inert")).toBe(false);

    const editor = screen.getByRole("textbox", {
      name: "Messaggio per l'assistente AI",
    });
    fireEvent.pointerDown(editor);
    fireEvent.click(editor);
    editor.textContent = "Ciao";
    fireEvent.input(editor);
    expect(editor).toHaveTextContent("Ciao");
    expect(
      screen.getByRole("dialog", { name: "Genera esercizio con AI" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Chiudi assistente" }),
    );
    await waitFor(() => {
      expect(tracker.stack).not.toContain(persistentWrapper);
    });
  });

  it("yields to UiSdkAgent confirmation AlertDialog and resumes staying above modals after", async () => {
    render(<CopilotWithModalHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Assistente AI" }));
    const aside = await screen.findByRole("complementary", {
      name: "Assistente AI",
    });
    const persistentWrapper = aside.parentElement!;

    const agent = getUiSdkAgent()!;
    const sensitive = agent
      .snapshot()
      .find((entry) => entry.label === "Azione sensibile");
    expect(sensitive).toBeDefined();

    const actPromise = agent.act({
      steps: [{ ref: sensitive!.ref, action: "press" }],
    });

    const alertDialog = await screen.findByRole("alertdialog", {
      name: "Conferma azione dell'assistente",
    });

    await waitFor(() => {
      const alertIndex = tracker.stack.indexOf(alertDialog);
      const assistantIndex = tracker.stack.indexOf(persistentWrapper);
      expect(alertIndex).toBeGreaterThanOrEqual(0);
      expect(assistantIndex).toBeGreaterThanOrEqual(0);
      expect(alertIndex).toBeGreaterThan(assistantIndex);
    });

    fireEvent.click(screen.getByRole("button", { name: "Rifiuta" }));
    await actPromise;

    fireEvent.click(screen.getByRole("button", { name: "Genera esercizio" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Genera esercizio con AI",
    });

    await waitFor(() => {
      const dialogIndex = tracker.stack.indexOf(dialog);
      const assistantIndex = tracker.stack.indexOf(persistentWrapper);
      expect(assistantIndex).toBeGreaterThan(dialogIndex);
    });
  });

  it("selectively reverts AI edits via history.undoSource('agent') while preserving subsequent manual edits", async () => {
    render(<CopilotWithModalHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Assistente AI" }));
    await screen.findByRole("complementary", { name: "Assistente AI" });

    const agent = getUiSdkAgent()!;
    const actRes = await agent.act({
      steps: [
        {
          ref: "Titolo posizione",
          action: "setValue",
          args: ["Backend Engineer"],
        },
      ],
    });
    expect(actRes.ok, actRes.error?.message).toBe(true);
    expect(screen.getByLabelText("Titolo posizione")).toHaveValue(
      "Backend Engineer",
    );

    // User makes a manual edit on a different field after the agent edit.
    const notesInput = screen.getByLabelText("Note interne");
    fireEvent.input(notesInput, { target: { value: "Modifica manuale utente" } });
    expect(notesInput).toHaveValue("Modifica manuale utente");

    const undoButton = await screen.findByRole("button", {
      name: /Annulla AI \(1\)/,
    });
    fireEvent.click(undoButton);

    await waitFor(() => {
      expect(screen.getByLabelText("Titolo posizione")).toHaveValue("");
    });
    expect(screen.getByLabelText("Note interne")).toHaveValue(
      "Modifica manuale utente",
    );
  });

  it("is available for admin viewers on /dashboard and hidden on /admin", async () => {
    mockPathname.current = "/dashboard";
    const { rerender } = render(<UiCopilotSheet viewer="admin-1:admin" />);

    expect(
      screen.getByRole("button", { name: "Assistente AI" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Assistente AI" }));
    expect(
      await screen.findByRole("complementary", { name: "Assistente AI" }),
    ).toBeInTheDocument();

    mockPathname.current = "/admin/users";
    rerender(<UiCopilotSheet viewer="admin-1:admin" />);

    expect(
      screen.queryByRole("button", { name: "Assistente AI" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("complementary", { name: "Assistente AI" }),
    ).not.toBeInTheDocument();
  });
});
