import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoCompanionClient } from "@/components/demo/demo-companion-client";
import type { DemoBridgeMessage } from "@/lib/demo/bridge";

const mockCheckHealth = vi.fn();
const mockResetDemo = vi.fn();
const mockSwitchPersona = vi.fn();

vi.mock("@/lib/actions/demo", () => ({
  checkHrDemoHealthAction: (...args: unknown[]) => mockCheckHealth(...args),
  resetHrDemoAction: (...args: unknown[]) => mockResetDemo(...args),
  switchDemoPersonaAction: (...args: unknown[]) => mockSwitchPersona(...args),
}));

class FakeBroadcastChannel {
  static instances: FakeBroadcastChannel[] = [];
  readonly name: string;
  private listeners = new Set<(event: MessageEvent) => void>();

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.instances.push(this);
  }

  addEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.add(listener);
  }

  removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.delete(listener);
  }

  postMessage(data: unknown) {
    for (const peer of FakeBroadcastChannel.instances) {
      if (peer !== this && peer.name === this.name) {
        const event = { data } as MessageEvent;
        for (const listener of peer.listeners) {
          listener(event);
        }
      }
    }
  }

  close() {
    FakeBroadcastChannel.instances = FakeBroadcastChannel.instances.filter(
      (item) => item !== this,
    );
  }
}

describe("DemoCompanionClient", () => {
  beforeEach(() => {
    window.localStorage.clear();
    FakeBroadcastChannel.instances = [];
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    mockCheckHealth.mockResolvedValue({
      success: true,
      state: "clean",
      reasons: [],
    });
    mockResetDemo.mockResolvedValue({
      success: true,
      ownerId: "anna-id",
      positions: 2,
      candidates: 7,
      applications: 8,
      removedPositions: 2,
      removedCandidates: 8,
      hasSofiaResume: true,
      health: { state: "clean", reasons: [] },
    });
    mockSwitchPersona.mockResolvedValue({
      success: true,
      id: "marco-id",
      name: "Marco Rossi",
      actor: "interviewer",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("warns immediately when demo data is stale and resets cleanly on click", async () => {
    const appPeer = new FakeBroadcastChannel("devrecruit-demo-bridge");
    const receivedByApp: DemoBridgeMessage[] = [];
    appPeer.addEventListener("message", (event) => {
      const msg = event.data as DemoBridgeMessage;
      receivedByApp.push(msg);
      if (msg.type === "ping") {
        appPeer.postMessage({
          type: "pong",
          id: msg.id,
          pathname: "/dashboard/positions/hr-demo-backend",
        } satisfies DemoBridgeMessage);
      }
    });

    window.localStorage.setItem(
      "dr-hr-demo-completed-steps",
      JSON.stringify(["public-apply"]),
    );

    render(
      <DemoCompanionClient
        initialHealth={{
          state: "dirty",
          reasons: [
            "Sofia Riva non è più in triage.",
            "È presente 1 candidatura aggiuntiva inserita in una prova precedente.",
          ],
        }}
      />,
    );

    expect(
      screen.getByText(/dati demo modificati o di una prova precedente/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sofia Riva non è più in triage."),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Ripristina prima di iniziare" }),
    );

    await waitFor(() => {
      expect(mockResetDemo).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByText(/Dati demo puliti/i)).toBeInTheDocument();
    expect(receivedByApp).toContainEqual(
      expect.objectContaining({ type: "refresh" }),
    );
    expect(window.localStorage.getItem("dr-hr-demo-completed-steps")).toBe(
      "[]",
    );

    appPeer.close();
  });

  it("switches POC persona and navigates the connected app window via BroadcastChannel", async () => {
    const appPeer = new FakeBroadcastChannel("devrecruit-demo-bridge");
    const receivedByApp: DemoBridgeMessage[] = [];
    appPeer.addEventListener("message", (event) => {
      const msg = event.data as DemoBridgeMessage;
      receivedByApp.push(msg);
      if (msg.type === "ping") {
        appPeer.postMessage({
          type: "pong",
          id: msg.id,
          pathname: "/dashboard",
        } satisfies DemoBridgeMessage);
      }
    });

    render(
      <DemoCompanionClient initialHealth={{ state: "clean", reasons: [] }} />,
    );

    expect(
      await screen.findByText("Collegata alla finestra dell'app"),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Apri sessione di Marta" }),
    );

    await waitFor(() => {
      expect(mockSwitchPersona).toHaveBeenCalledWith("marco.rossi@example.com");
      expect(receivedByApp).toContainEqual({
        type: "navigate",
        href: "/dashboard/sessions/hr-demo-session-marta-1",
        hardReload: true,
      });
    });

    appPeer.close();
  });
});
