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

    expect(mockResetDemo).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("button", { name: "Ripristina scenario demo" }),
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
      screen.getByRole("button", { name: "Apri Le mie azioni di Marco" }),
    );

    await waitFor(() => {
      expect(mockSwitchPersona).toHaveBeenCalledWith("marco.rossi@example.com");
      expect(receivedByApp).toContainEqual({
        type: "navigate",
        href: "/dashboard",
        hardReload: true,
      });
    });

    appPeer.close();
  });

  it("does not re-open the stale warning on window focus during an active demo or after dismissal", async () => {
    mockCheckHealth.mockResolvedValue({
      success: true,
      state: "dirty",
      reasons: ["È presente 1 candidatura aggiuntiva inserita in una prova precedente."],
    });

    render(
      <DemoCompanionClient initialHealth={{ state: "clean", reasons: [] }} />,
    );

    expect(screen.getByText(/Dati demo puliti/i)).toBeInTheDocument();

    fireEvent(window, new Event("focus"));

    expect(await screen.findByText(/Demo in corso/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/dati demo modificati o di una prova precedente/i),
    ).not.toBeInTheDocument();
  });

  it("shows In vista only for the active next step when both route and persona match, and handles disconnect", async () => {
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

    window.localStorage.setItem(
      "dr-hr-demo-completed-steps",
      JSON.stringify(["public-apply", "manual-candidate"]),
    );

    render(
      <DemoCompanionClient
        initialHealth={{ state: "clean", reasons: [] }}
        initialPersonaEmail="anna.conti@example.com"
      />,
    );

    expect(await screen.findAllByText("In vista")).toHaveLength(1);

    // Simulate closing the app tab: detach its listener, notify disconnect, close channel
    appPeer.removeEventListener("message", onAppMessage);
    act(() => {
      appPeer.postMessage({ type: "disconnect" } satisfies DemoBridgeMessage);
    });
    appPeer.close();

    expect(
      await screen.findByText(
        "I pulsanti aprono una finestra dedicata dell'app",
      ),
    ).toBeInTheDocument();
  });

  it("keeps Prossimo instead of In vista when the route matches but the active persona differs", async () => {
    const appPeer = new FakeBroadcastChannel("devrecruit-demo-bridge");
    appPeer.addEventListener("message", (event) => {
      const msg = event.data as DemoBridgeMessage;
      if (msg.type === "ping") {
        appPeer.postMessage({
          type: "pong",
          id: msg.id,
          pathname: "/dashboard",
        } satisfies DemoBridgeMessage);
      }
    });

    window.localStorage.setItem(
      "dr-hr-demo-completed-steps",
      JSON.stringify([
        "public-apply",
        "manual-candidate",
        "anna-action-center",
        "position-overview",
        "sofia-triage",
        "sofia-schedule-screening",
      ]),
    );

    render(
      <DemoCompanionClient
        initialHealth={{ state: "clean", reasons: [] }}
        initialPersonaEmail="anna.conti@example.com"
      />,
    );

    expect(
      await screen.findByText("Collegata alla finestra dell'app"),
    ).toBeInTheDocument();
    expect(screen.queryByText("In vista")).not.toBeInTheDocument();
    const giuliaCard = screen
      .getByText("Giulia fa il colloquio")
      .closest("article");
    expect(giuliaCard).toHaveTextContent("Prossimo");

    appPeer.close();
  });

  it("resumes at the next card and waits for the preselected position before showing In vista", async () => {
    const peer = new FakeBroadcastChannel("devrecruit-demo-bridge");
    window.localStorage.setItem("dr-hr-demo-completed-steps", '["public-apply"]');
    render(
      <DemoCompanionClient
        initialHealth={{ state: "clean", reasons: [] }}
        initialPersonaEmail="anna.conti@example.com"
      />,
    );

    const next = screen.getByRole("article", { name: /Anna inserisce/ });
    next.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByRole("button", { name: "Riprendi" }));
    expect(next).toHaveFocus();
    expect(next.scrollIntoView).toHaveBeenCalled();
    const location = { type: "location", pathname: "/dashboard/candidates/new" };
    act(() => peer.postMessage(location));
    expect(next).toHaveTextContent("Prossimo");

    const open = screen.getByRole("button", { name: "Apri Nuovo candidato" });
    fireEvent.click(open);
    await screen.findByText(/Apertura della pagina/);
    await waitFor(() => expect(mockSwitchPersona).toHaveBeenCalled());
    act(() => peer.postMessage({ type: "disconnect" }));
    expect(open).toBeDisabled();
    act(() => peer.postMessage({ ...location, search: "?positionId=hr-demo-backend" }));
    expect(next).toHaveTextContent("In vista");
    expect(open).toBeEnabled();
    peer.close();
  });

  it("checks missed steps only after navigation, persists the count and keeps progress on a revisit", async () => {
    const peer = new FakeBroadcastChannel("devrecruit-demo-bridge");
    const requests: string[] = [];
    peer.addEventListener("message", ({ data }) => {
      if (data.type === "navigate") requests.push(data.href);
    });
    render(
      <DemoCompanionClient initialHealth={{ state: "clean", reasons: [] }} />,
    );
    const location = (pathname: string) =>
      act(() => peer.postMessage({ type: "location", pathname }));
    location("/recruiting");

    fireEvent.click(screen.getByRole("button", { name: "Apri la posizione" }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toBe("/dashboard/positions/hr-demo-backend");
    location("/dashboard");
    expect(screen.getByText("0/15")).toBeInTheDocument();

    location(requests[0]);
    expect(screen.getByText("3/15")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: /colpo d.occhio/ })).toHaveTextContent("In vista");
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(3);
    expect(JSON.parse(window.localStorage.getItem("dr-hr-demo-completed-steps")!))
      .toEqual(["public-apply", "manual-candidate", "anna-action-center"]);

    fireEvent.click(screen.getByRole("button", { name: "Apri Nuovo candidato" }));
    await waitFor(() => expect(requests).toHaveLength(2));
    act(() => peer.postMessage({
      type: "location",
      pathname: "/dashboard/candidates/new",
      search: "?positionId=hr-demo-backend",
    }));
    expect(screen.getByText("3/15")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /Anna inserisce/ }));
    expect(screen.getByText("2/15")).toBeInTheDocument();
    peer.close();
  });

  it("does not tick a step when the persona switch fails", async () => {
    mockSwitchPersona.mockResolvedValueOnce({ success: false, error: "Profilo non disponibile" });
    render(
      <DemoCompanionClient initialHealth={{ state: "clean", reasons: [] }} />,
    );
    const open = screen.getByRole("button", { name: "Apri Nuovo candidato" });
    fireEvent.click(open);
    await waitFor(() => expect(open).toBeEnabled());
    expect(screen.getByText("0/15")).toBeInTheDocument();
  });
});
