import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PasswordInput from "@/components/ui/password-input";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";

describe("UI SDK agent bridge", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  it("requires confirmation for controls marked with data-agent-confirm", async () => {
    const agent = getUiSdkAgent();
    const confirmSpy = vi.fn().mockReturnValue(false);
    vi.stubGlobal("confirm", confirmSpy);
    const onDelete = vi.fn();

    render(
      <Button data-agent-confirm="Eliminare?" onClick={onDelete}>
        Elimina elemento
      </Button>,
    );

    const result = await agent!.act({
      steps: [{ ref: "Elimina elemento", action: "press" }],
    });

    expect(confirmSpy).toHaveBeenCalledWith("Eliminare?");
    expect(result.ok).toBe(false);
    expect(onDelete).not.toHaveBeenCalled();
  });
});
