import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommandPalette } from "@/components/dashboard/command-palette";
import { subscribeCopilotToggle } from "@/components/dashboard/copilot-events";
import { getUiSdkAgent } from "@/lib/ui-sdk-agent";

const mockPush = vi.fn();
const mockSetTheme = vi.fn();
const mockPathname = vi.hoisted(() => ({ current: "/dashboard" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPathname.current,
}));

vi.mock("@/lib/preferences", () => ({
  useAppTheme: () => ({ setTheme: mockSetTheme, resolvedTheme: "light" }),
}));

describe("CommandPalette", () => {
  afterEach(() => {
    mockPathname.current = "/dashboard";
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("opens, runs quick actions, switches theme subpage, and searches server results", async () => {
    const onCopilotToggle = vi.fn();
    const unsub = subscribeCopilotToggle(onCopilotToggle);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          items: [
            {
              id: "position:pos-1",
              kind: "position",
              label: "Senior React Developer",
              subtitle: "Aperta",
              href: "/dashboard/positions/pos-1",
            },
          ],
        }),
      })),
    );

    try {
      const agent = getUiSdkAgent()!;
      render(<CommandPalette actor="owner" />);

      const trigger = screen.getByRole("button", {
        name: "Ricerca rapida e comandi",
      });
      const triggerEntry = agent
        .snapshot()
        .find((entry) => entry.label === "Ricerca rapida e comandi");
      expect(triggerEntry).toBeDefined();

      fireEvent.click(trigger);
      const searchInput = await screen.findByRole("combobox", {
        name: "Cerca posizioni, candidati, sessioni o comandi",
      });

      fireEvent.input(searchInput, { target: { value: "React" } });
      const resultItem = await screen.findByRole("option", {
        name: /Senior React Developer/i,
      });
      fireEvent.click(resultItem);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/dashboard/positions/pos-1");
      });

      fireEvent.click(trigger);
      const themeOption = await screen.findByText("Cambia tema…");
      fireEvent.click(themeOption);

      const darkOption = await screen.findByText("Scuro");
      fireEvent.click(darkOption);
      expect(mockSetTheme).toHaveBeenCalledWith("dark");

      fireEvent.click(trigger);
      const copilotOption = await screen.findByText("Apri Assistente AI");
      fireEvent.click(copilotOption);
      expect(onCopilotToggle).toHaveBeenCalledTimes(1);
    } finally {
      unsub();
    }
  });

  it("hides the assistant action on /admin routes", async () => {
    mockPathname.current = "/admin/users";
    render(<CommandPalette actor="admin" />);

    fireEvent.click(
      screen.getByRole("button", { name: "Ricerca rapida e comandi" }),
    );
    await screen.findByRole("combobox", {
      name: "Cerca posizioni, candidati, sessioni o comandi",
    });

    expect(screen.queryByText("Apri Assistente AI")).not.toBeInTheDocument();
  });
});
