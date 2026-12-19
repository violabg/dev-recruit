import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
let search = "";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/dashboard/positions",
  useSearchParams: () => new URLSearchParams(search),
}));

import { UrlSearchInput } from "@/components/url-filters";

const box = () => screen.getByRole<HTMLInputElement>("searchbox");
const type = (value: string) =>
  fireEvent.input(box(), { target: { value } });

describe("UrlSearchInput", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    search = "";
  });
  afterEach(() => vi.useRealTimers());

  it("keeps the text typed while its own search is loading", () => {
    const { rerender } = render(<UrlSearchInput placeholder="Cerca" />);
    type("ja");
    act(() => vi.advanceTimersByTime(1000));
    expect(router.replace).toHaveBeenCalledWith(
      "/dashboard/positions?search=ja",
      undefined,
    );
    expect(box()).toBeEnabled();

    type("java");
    search = "search=ja";
    rerender(<UrlSearchInput placeholder="Cerca" />);
    expect(box()).toHaveValue("java");
  });

  it("follows a change made elsewhere", () => {
    search = "search=java";
    const { rerender } = render(<UrlSearchInput placeholder="Cerca" />);
    expect(box()).toHaveValue("java");

    search = "";
    rerender(<UrlSearchInput placeholder="Cerca" />);
    expect(box()).toHaveValue("");
  });
});
