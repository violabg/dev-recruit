import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DatePicker } from "@/components/ui/date-picker";

describe("DatePicker calendar layout and month/year jump", () => {
  it("keeps native table semantics for weekdays and weeks and fits popover width to content", async () => {
    render(
      <DatePicker
        aria-label="Data colloquio"
        defaultValue="2026-12-12"
        presentation="popover"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Apri calendario" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog.className).toContain("w-fit");
    expect(dialog.className).toContain("m-0");

    const grid = screen.getByRole("grid");
    expect(grid.tagName).toBe("TABLE");

    const thead = grid.querySelector("thead")!;
    const tbody = grid.querySelector("tbody")!;
    expect(thead.className).not.toContain("grid");
    expect(tbody.className).not.toContain("grid");

    const weekdays = grid.querySelectorAll('th[data-slot="calendar-weekday"]');
    expect(weekdays).toHaveLength(7);
    for (const th of weekdays) {
      expect(th.className).not.toMatch(/\b(flex|inline-flex|grid)\b/);
    }

    const days = grid.querySelectorAll('td[data-slot="calendar-day"]');
    expect(days.length).toBeGreaterThanOrEqual(28);
    for (const td of days) {
      expect(td.className).not.toMatch(/\b(flex|inline-flex|grid)\b/);
    }
  });

  it("lets the user jump directly to any month and year without closing the calendar", async () => {
    render(
      <DatePicker
        aria-label="Data di nascita"
        defaultValue="2026-12-12"
        presentation="popover"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Apri calendario" }));
    await screen.findByRole("dialog");

    // Pick month: Marzo
    fireEvent.click(screen.getByRole("combobox", { name: "Seleziona mese" }));
    fireEvent.click(await screen.findByRole("option", { name: "Marzo" }));

    await waitFor(() => {
      expect(screen.getByRole("grid")).toHaveAttribute(
        "aria-label",
        expect.stringMatching(/marzo 2026/i),
      );
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Pick year: 1994
    fireEvent.click(screen.getByRole("combobox", { name: "Seleziona anno" }));
    fireEvent.click(await screen.findByRole("option", { name: "1994" }));

    await waitFor(() => {
      expect(screen.getByRole("grid")).toHaveAttribute(
        "aria-label",
        expect.stringMatching(/marzo 1994/i),
      );
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Arrow navigation stays in sync with the selectors.
    fireEvent.click(screen.getByRole("button", { name: "Mese successivo" }));
    await waitFor(() => {
      expect(screen.getByRole("grid")).toHaveAttribute(
        "aria-label",
        expect.stringMatching(/aprile 1994/i),
      );
      expect(
        screen.getByRole("combobox", { name: "Seleziona mese" }),
      ).toHaveTextContent(/Aprile/i);
    });
  });
});
