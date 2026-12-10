import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/ui/password-input";
import { Textarea } from "@/components/ui/textarea";
import { UiSdkAgent } from "@/components/ui-sdk-agent";
import { useAgentStagedChanges } from "@/hooks/use-agent-staged-changes";
import { getUiSdkAgent, getUiSdkHistory } from "@/lib/ui-sdk-agent";

function StagedPreviewHarness() {
  const { sessions, staged, stage, revertLast, revertAll } =
    useAgentStagedChanges();

  return (
    <div>
      <Input aria-label="Ruolo" defaultValue="Junior" />
      <Textarea aria-label="Descrizione" defaultValue="Bozza iniziale" />
      <Button
        onClick={() => {
          void stage("Aggiorna ruolo", [{ ref: "Ruolo", value: "Senior" }]);
        }}
      >
        Proponi 1
      </Button>
      <Button
        onClick={() => {
          void stage("Aggiorna descrizione", [
            { ref: "Descrizione", value: "Descrizione completa" },
          ]);
        }}
      >
        Proponi 2
      </Button>
      {staged && (
        <>
          <span data-testid="staged-count">{sessions.length}</span>
          <Button
            onClick={() => {
              void revertLast();
            }}
          >
            Ripristina ultima
          </Button>
          <Button
            onClick={() => {
              void revertAll();
            }}
          >
            Ripristina tutte
          </Button>
        </>
      )}
    </div>
  );
}

describe("UI SDK agent bridge", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    getUiSdkHistory()?.clear();
  });

  it("snapshots and drives migrated UI SDK components", async () => {
    const agent = getUiSdkAgent();
    expect(agent).not.toBeNull();

    const onClick = vi.fn();
    render(
      <div>
        <Input aria-label="Titolo posizione" defaultValue="Frontend" />
        <Button onClick={onClick}>Salva</Button>
      </div>,
    );

    const before = agent!.snapshot();
    const input = before.find((c) => c.label === "Titolo posizione");
    expect(input).toBeDefined();
    expect(input?.value).toBe("Frontend");

    const result = await agent!.act({
      steps: [
        { ref: "Titolo posizione", action: "setValue", args: ["Fullstack"] },
        { ref: "Salva", action: "press" },
      ],
    });

    expect(result.ok).toBe(true);
    expect(screen.getByLabelText("Titolo posizione")).toHaveValue("Fullstack");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("redacts PasswordInput values with data-agent-secret", () => {
    const agent = getUiSdkAgent();
    render(
      <PasswordInput aria-label="Password account" defaultValue="super-secret" />,
    );

    const entry = agent!.snapshot().find((c) => c.label === "Password account");
    expect(entry).toBeDefined();
    expect(entry?.value).toBe("[redacted]");
  });

  it("prompts via in-app AlertDialog for controls marked with data-agent-confirm", async () => {
    const agent = getUiSdkAgent();
    const onDelete = vi.fn();

    render(
      <>
        <UiSdkAgent />
        <Button data-agent-confirm="Eliminare elemento?" onClick={onDelete}>
          Elimina elemento
        </Button>
      </>,
    );

    // 1. User refuses the confirmation dialog
    let pendingAct = agent!.act({
      steps: [{ ref: "Elimina elemento", action: "press" }],
    });
    expect(
      await screen.findByText("Eliminare elemento?"),
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Rifiuta" }));
    });
    const refused = await pendingAct;
    expect(refused.ok).toBe(false);
    expect(onDelete).not.toHaveBeenCalled();

    // 2. User confirms the dialog
    pendingAct = agent!.act({
      steps: [{ ref: "Elimina elemento", action: "press" }],
    });
    expect(
      await screen.findByText("Eliminare elemento?"),
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Conferma" }));
    });
    const approved = await pendingAct;
    expect(approved.ok).toBe(true);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("stages multiple requests in a stack and reverts one-by-one or all", async () => {
    render(<StagedPreviewHarness />);

    const input = screen.getByLabelText("Ruolo");
    const textarea = screen.getByLabelText("Descrizione");
    expect(input).toHaveValue("Junior");
    expect(textarea).toHaveValue("Bozza iniziale");

    // Request 1: stage Input
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Proponi 1" }));
    });
    expect(await screen.findByTestId("staged-count")).toHaveTextContent("1");
    expect(input).toHaveValue("Senior");
    expect(input).toHaveAttribute("data-agent-highlighted");

    // Request 2: stage Textarea on top of Request 1
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Proponi 2" }));
    });
    await waitFor(() => {
      expect(screen.getByTestId("staged-count")).toHaveTextContent("2");
    });
    expect(textarea).toHaveValue("Descrizione completa");
    expect(textarea).toHaveAttribute("data-agent-highlighted");
    expect(input).toHaveAttribute("data-agent-highlighted");

    // Revert only Request 2 — Request 1 and its highlight stay intact
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Ripristina ultima" }));
    });
    await waitFor(() => {
      expect(screen.getByTestId("staged-count")).toHaveTextContent("1");
      expect(textarea).toHaveValue("Bozza iniziale");
    });
    expect(textarea).not.toHaveAttribute("data-agent-highlighted");
    expect(input).toHaveValue("Senior");
    expect(input).toHaveAttribute("data-agent-highlighted");

    // Revert remaining Request 1
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Ripristina tutte" }));
    });
    await waitFor(() => {
      expect(input).toHaveValue("Junior");
    });
    expect(input).not.toHaveAttribute("data-agent-highlighted");
  });

  it("snapshots, drives, and tracks history for Textarea step-by-step via seek", async () => {
    const agent = getUiSdkAgent()!;
    const history = getUiSdkHistory()!;
    history.clear();

    render(
      <div>
        <Input aria-label="Titolo" defaultValue="Frontend" />
        <Textarea aria-label="Note colloquio" defaultValue="Iniziale" />
      </div>,
    );

    const checkpoint0 = history.position();

    // Request 1: update Input
    await act(async () => {
      await agent.act({
        steps: [{ ref: "Titolo", action: "setValue", args: ["Staff Frontend"] }],
      });
    });
    const checkpoint1 = history.position();
    expect(checkpoint1).toBeGreaterThan(checkpoint0);

    // Request 2: update Textarea
    await act(async () => {
      await agent.act({
        steps: [
          {
            ref: "Note colloquio",
            action: "setValue",
            args: ["Ottima padronanza React e TypeScript"],
          },
        ],
      });
    });
    const checkpoint2 = history.position();
    expect(checkpoint2).toBeGreaterThan(checkpoint1);
    expect(screen.getByLabelText("Titolo")).toHaveValue("Staff Frontend");
    expect(screen.getByLabelText("Note colloquio")).toHaveValue(
      "Ottima padronanza React e TypeScript",
    );

    // Undo Request 2 only
    await act(async () => {
      await history.seek(checkpoint1);
    });
    expect(screen.getByLabelText("Titolo")).toHaveValue("Staff Frontend");
    expect(screen.getByLabelText("Note colloquio")).toHaveValue("Iniziale");

    // Redo Request 2
    await act(async () => {
      await history.seek(checkpoint2);
    });
    expect(screen.getByLabelText("Note colloquio")).toHaveValue(
      "Ottima padronanza React e TypeScript",
    );

    // Undo Request 2 then Request 1
    await act(async () => {
      await history.seek(checkpoint1);
      await history.seek(checkpoint0);
    });
    expect(screen.getByLabelText("Titolo")).toHaveValue("Frontend");
    expect(screen.getByLabelText("Note colloquio")).toHaveValue("Iniziale");
  });

  it("undoes only agent changes via history.undoSource('agent')", async () => {
    const agent = getUiSdkAgent()!;
    const history = getUiSdkHistory()!;
    history.clear();

    render(
      <div>
        <Input aria-label="Sede" defaultValue="Milano" />
        <Input aria-label="Note" defaultValue="" />
      </div>,
    );

    // Agent modifies Sede
    await act(async () => {
      await agent.act({
        steps: [{ ref: "Sede", action: "setValue", args: ["Remoto"] }],
      });
    });

    // User manually modifies Note
    await act(async () => {
      fireEvent.input(screen.getByLabelText("Note"), {
        target: { value: "Urgente" },
      });
    });

    expect(screen.getByLabelText("Sede")).toHaveValue("Remoto");
    expect(screen.getByLabelText("Note")).toHaveValue("Urgente");

    await act(async () => {
      await history.undoSource("agent");
    });

    expect(screen.getByLabelText("Sede")).toHaveValue("Milano");
    expect(screen.getByLabelText("Note")).toHaveValue("Urgente");
  });
});
