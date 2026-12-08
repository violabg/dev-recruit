import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
let search = "";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/dashboard/positions",
  useSearchParams: () => new URLSearchParams(search),
}));

import { useUrlParams } from "@/hooks/use-url-params";

describe("useUrlParams", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    search = "q=java&page=3&status=draft";
  });

  it("reads a param with a fallback", () => {
    const { result } = renderHook(() => useUrlParams());
    expect(result.current.get("q")).toBe("java");
    expect(result.current.get("owner", "all")).toBe("all");
  });

  it("goes back to the first page and drops empty or default values", () => {
    const { result } = renderHook(() => useUrlParams());
    expect(
      result.current.hrefWith(
        { q: "", status: "open" },
        { defaults: { status: "open" } },
      ),
    ).toBe("/dashboard/positions");
    expect(result.current.hrefWith({ owner: "mine" })).toBe(
      "/dashboard/positions?q=java&status=draft&owner=mine",
    );
  });

  it("keeps the page when asked and replaces the history entry", () => {
    const { result } = renderHook(() => useUrlParams());
    act(() => result.current.setParams({ view: "grid" }, { keepPage: true }));
    expect(router.replace).toHaveBeenCalledWith(
      "/dashboard/positions?q=java&page=3&status=draft&view=grid",
      undefined,
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});
