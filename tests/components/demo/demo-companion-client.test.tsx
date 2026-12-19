import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
      positions: 3,
      candidates: 7,
      applications: 8,
      removedPositions: 3,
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
      "dr-hr-demo-completed-steps-v2",
      JSON.stringify(["setup-draft-path"]),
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
      screen.getByText(/dati demo modificati da una prova precedente/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sofia Riva non è più in triage."),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Ripristina prima di iniziare" }),
    );

    expect(mockResetDemo).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("button", { name: "Ripristina scenario demo" }),
    );

    await waitFor(() => {
      expect(mockResetDemo).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByText(/Dati pronti/i)).toBeInTheDocument();
    expect(receivedByApp).toContainEqual(
      expect.objectContaining({ type: "refresh" }),
    );
    expect(window.localStorage.getItem("dr-hr-demo-completed-steps-v2")).toBe(
      "[]",
    );

    appPeer.close();
  });

  it("jumps directly to Chapter 3 without auto-completing earlier chapters and switches persona", async () => {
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
      <DemoCompanionClient
        initialHealth={{ state: "clean", reasons: [] }}
        initialPersonaEmail="anna.conti@example.com"
      />,
    );

    expect(
      await screen.findByText("Collegata alla finestra dell’app"),
    ).toBeInTheDocument();

    // Jump directly to Chapter 3
    fireEvent.click(screen.getByRole("button", { name: /Colloqui e team/i }));

    fireEvent.click(
      screen.getByRole("button", { name: "Entra come Marco Rossi" }),
    );

    await waitFor(() => {
      expect(mockSwitchPersona).toHaveBeenCalledWith("marco.rossi@example.com");
      expect(receivedByApp).toContainEqual({
        type: "navigate",
        href: "/dashboard",
        hardReload: true,
      });
    });

    // Jumping to Chapter 3 must NOT auto-tick Chapter 1 or Chapter 2 steps
    expect(screen.getByText("0/13")).toBeInTheDocument();

    appPeer.close();
  });

  it("auto-highlights progressive actions on matching pages and advances on target-interacted", async () => {
    const appPeer = new FakeBroadcastChannel("devrecruit-demo-bridge");
    const highlights: DemoBridgeMessage[] = [];
    appPeer.addEventListener("message", (event) => {
      const msg = event.data as DemoBridgeMessage;
      if (msg.type === "ping") {
        appPeer.postMessage({
          type: "pong",
          id: msg.id,
          pathname: "/dashboard/positions/hr-demo-frontend-draft",
          search: "?tab=percorso",
        } satisfies DemoBridgeMessage);
      }
      if (msg.type === "highlight") {
        highlights.push(msg);
      }
    });

    render(
      <DemoCompanionClient
        initialHealth={{ state: "clean", reasons: [] }}
        initialPersonaEmail="anna.conti@example.com"
      />,
    );

    expect(
      await screen.findByText("Pagina pronta nell’app"),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(highlights).toContainEqual({
        type: "highlight",
        label: "Aggiungi fase|addPhaseSubmit",
        stepIndex: 1,
        persistent: true,
      });
    });

    // Simulate the presenter clicking the highlighted button in the app
    act(() => {
      appPeer.postMessage({
        type: "target-interacted",
        label: "Aggiungi fase|addPhaseSubmit",
      } satisfies DemoBridgeMessage);
    });

    await waitFor(() => {
      expect(highlights).toContainEqual({
        type: "highlight",
        label: "Prepara la fase|prepareFirstPhase",
        stepIndex: 2,
        persistent: true,
      });
    });

    appPeer.close();
  });

  it("does not re-open the stale warning on window focus during an active demo", async () => {
    mockCheckHealth.mockResolvedValue({
      success: true,
      state: "dirty",
      reasons: ["È presente 1 candidatura aggiuntiva inserita in una prova precedente."],
    });

    render(
      <DemoCompanionClient
        initialHealth={{ state: "clean", reasons: [] }}
        initialPersonaEmail="anna.conti@example.com"
      />,
    );

    expect(screen.getByText(/Dati pronti/i)).toBeInTheDocument();

    fireEvent(window, new Event("focus"));

    expect(await screen.findByText(/Demo in corso/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/dati demo modificati da una prova precedente/i),
    ).not.toBeInTheDocument();
  });

  it("handles disconnect cleanly and does not tick steps when persona switch fails", async () => {
    const appPeer = new FakeBroadcastChannel("devrecruit-demo-bridge");
    const onAppMessage = (event: MessageEvent) => {
      const msg = event.data as DemoBridgeMessage;
      if (msg.type === "ping") {
        appPeer.postMessage({
          type: "pong",
          id: msg.id,
          pathname: "/dashboard",
        } satisfies DemoBridgeMessage);
      }
    };
    appPeer.addEventListener("message", onAppMessage);

    render(
      <DemoCompanionClient
        initialHealth={{ state: "clean", reasons: [] }}
        initialPersonaEmail="anna.conti@example.com"
      />,
    );

    expect(
      await screen.findByText("Collegata alla finestra dell’app"),
    ).toBeInTheDocument();

    appPeer.removeEventListener("message", onAppMessage);
    act(() => {
      appPeer.postMessage({ type: "disconnect" } satisfies DemoBridgeMessage);
    });
    appPeer.close();

    expect(
      await screen.findByText(
        "I pulsanti aprono una finestra dedicata dell’app",
      ),
    ).toBeInTheDocument();

    mockSwitchPersona.mockResolvedValueOnce({
      success: false,
      error: "Profilo non disponibile",
    });
    const open = screen.getByRole("button", {
      name: "Apri la bozza Frontend Engineer",
    });
    fireEvent.click(open);
    await waitFor(() => expect(open).toBeEnabled());
    expect(screen.getByText("0/13")).toBeInTheDocument();
  });
});
