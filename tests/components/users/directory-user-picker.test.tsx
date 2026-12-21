import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddDirectoryUserForm } from "@/components/users/add-directory-user-form";
import {
  DirectoryUserSinglePicker,
  DirectoryUsersMultiPicker,
} from "@/components/users/directory-user-picker";
import { UiSdkAgent } from "@/components/ui-sdk-agent";
import type { DirectorySearchResult } from "@/lib/utils/entra";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/actions/users", () => ({
  provisionDirectoryUserAction: vi.fn().mockResolvedValue({
    success: true,
    userId: "u-new",
  }),
}));

const OID_ADMIN = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
const OID_NEW = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e";
const OID_BANNED = "c3d4e5f6-a7b8-4c9d-0e1f2a3b4c5d6e7f";

const ADMIN_HIT: DirectorySearchResult = {
  oid: OID_ADMIN,
  displayName: "Paolo Admin",
  firstName: "Paolo",
  lastName: "Admin",
  email: "paolo@spindox.it",
  jobTitle: "Lead",
  department: "Tech",
  localUserId: "local-admin",
  actor: "admin",
  banned: false,
};

const NEW_HIT: DirectorySearchResult = {
  oid: OID_NEW,
  displayName: "Chiara Nuova",
  firstName: "Chiara",
  lastName: "Nuova",
  email: "chiara@spindox.it",
  jobTitle: "Engineer",
  department: "Cloud",
  localUserId: null,
  actor: null,
  banned: false,
};

const BANNED_HIT: DirectorySearchResult = {
  oid: OID_BANNED,
  displayName: "Bloccato Ex",
  firstName: "Bloccato",
  lastName: "Ex",
  email: "bloccato@spindox.it",
  jobTitle: null,
  department: null,
  localUserId: "local-banned",
  actor: "interviewer",
  banned: true,
};

function installDomStubs() {
  if (!globalThis.ResizeObserver) {
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  installDomStubs();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("DirectoryUserSinglePicker SSR", () => {
  it("renders on the server without crashing on ComboboxFieldLabel", () => {
    const html = renderToStaticMarkup(
      <DirectoryUserSinglePicker
        id="dir-single"
        label="Dipendente Spindox"
        value={null}
        onSelect={vi.fn()}
      />,
    );

    expect(html).toContain("Dipendente Spindox");
    expect(html).toContain('for="dir-single"');
  });
});

describe("DirectoryUsersMultiPicker", () => {
  it("merges local matches with remote results, disables banned items, and manages chips", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ users: [NEW_HIT, BANNED_HIT] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const onChange = vi.fn();
    render(
      <DirectoryUsersMultiPicker
        id="interviewers"
        selected={["local-poc"]}
        onChange={onChange}
        initialUsers={[
          { id: "local-poc", name: "Chiara Locale", email: "locale@example.com" },
        ]}
        ariaLabel="Intervistatori"
      />,
    );

    const input = screen.getByRole("combobox", { name: "Intervistatori" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "chiara" } });

    await waitFor(
      () => {
        expect(fetchMock).toHaveBeenCalledWith(
          "/api/directory/users?q=chiara",
          expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
      },
      { timeout: 2000 },
    );

    expect(await screen.findByText("Chiara Nuova")).toBeInTheDocument();
    // Local POC persona stays visible while remote search is active
    expect(
      screen.getByRole("option", { name: /Chiara Locale/ }),
    ).toBeInTheDocument();

    const bannedOption = screen
      .getByText("Bloccato Ex")
      .closest('[role="option"]');
    expect(bannedOption).toHaveAttribute("aria-disabled", "true");

    await act(async () => {
      fireEvent.click(screen.getByText("Chiara Nuova"));
    });
    expect(onChange).toHaveBeenCalledWith([
      "local-poc",
      `entra:${OID_NEW}`,
    ]);
  });

  it("degrades gracefully to local users on 403 without showing an error alert", async () => {
    const fetchMock = vi.fn(async () => new Response("forbidden", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <DirectoryUsersMultiPicker
        id="interviewers"
        selected={[]}
        onChange={vi.fn()}
        initialUsers={[
          { id: "local-1", name: "Marco Rossi", email: "marco@spindox.it" },
        ]}
        ariaLabel="Intervistatori"
      />,
    );

    const input = screen.getByRole("combobox", { name: "Intervistatori" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "marco" } });

    await waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 2000 });
    expect(screen.getByText("Marco Rossi")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a keyboard-reachable retry button outside the popup on 502 error", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls++;
      if (calls === 1) return new Response("bad gateway", { status: 502 });
      return new Response(JSON.stringify({ users: [NEW_HIT] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <DirectoryUsersMultiPicker
        id="interviewers"
        selected={[]}
        onChange={vi.fn()}
        initialUsers={[]}
        ariaLabel="Intervistatori"
      />,
    );

    const input = screen.getByRole("combobox", { name: "Intervistatori" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "chiara" } });

    const alert = await screen.findByRole("alert", {}, { timeout: 2000 });
    const retry = screen.getByRole("button", { name: "Riprova" });
    expect(alert).toContainElement(retry);
    expect(retry.closest('[role="listbox"]')).toBeNull();

    await act(async () => {
      fireEvent.click(retry);
    });
    expect(await screen.findByText("Chiara Nuova")).toBeInTheDocument();
  });
});

describe("AddDirectoryUserForm & UI SDK agent", () => {
  it("resets actor to interviewer when switching from an admin to a new employee and exposes data-agent-confirm", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("q=paolo")) {
        return new Response(JSON.stringify({ users: [ADMIN_HIT] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ users: [NEW_HIT] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <>
        <UiSdkAgent />
        <AddDirectoryUserForm />
      </>,
    );

    const input = screen.getByRole("combobox", { name: "Dipendente Spindox" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "paolo" } });
    fireEvent.click(await screen.findByText("Paolo Admin", {}, { timeout: 2000 }));

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /Attore/ })).toHaveTextContent(
        "Amministratore",
      );
    });

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "chiara" } });
    fireEvent.click(await screen.findByText("Chiara Nuova", {}, { timeout: 2000 }));

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /Attore/ })).toHaveTextContent(
        "Intervistatore",
      );
    });

    const submit = screen.getByRole("button", { name: "Aggiungi dipendente" });
    expect(submit).toHaveAttribute(
      "data-agent-confirm",
      "Aggiungere Chiara Nuova con ruolo Intervistatore?",
    );

    const agent = getUiSdkAgent();
    expect(agent).not.toBeNull();
    const controls = agent!.snapshot();
    expect(
      controls.some((control) => control.label === "Dipendente Spindox"),
    ).toBe(true);
  });
});
