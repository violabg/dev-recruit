import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/components/ui/toast";
import { useAction } from "@/hooks/use-action";
import { GENERIC_ERROR, type ActionResult } from "@/lib/utils/action-result";

vi.mock("@/components/ui/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const navigation = vi.hoisted(() => ({ unstable_rethrow: vi.fn() }));
vi.mock("next/navigation", () => navigation);

describe("useAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("toasts the success message and passes the data on", async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useAction());

    let data: unknown;
    await act(async () => {
      data = await result.current.run(
        async () => ({ success: true as const, id: "1" }),
        { success: ({ id }) => `Creato ${id}`, onSuccess },
      );
    });

    expect(data).toEqual({ success: true, id: "1" });
    expect(toast.success).toHaveBeenCalledWith("Creato 1");
    expect(onSuccess).toHaveBeenCalledWith({ success: true, id: "1" });
  });

  it("toasts the action's own message on failure and resolves null", async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useAction());

    let data: unknown;
    await act(async () => {
      data = await result.current.run(
        async () => ({ success: false as const, error: "Posizione chiusa" }),
        { onSuccess },
      );
    });

    expect(data).toBeNull();
    expect(toast.error).toHaveBeenCalledWith("Posizione chiusa");
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("uses the title, the fallback and onError when given", async () => {
    const onError = vi.fn();
    const { result } = renderHook(() => useAction());

    await act(async () => {
      await result.current.run(
        async (): Promise<ActionResult> => {
          throw new Error();
        },
        { errorTitle: "Impossibile salvare" },
      );
      await result.current.run(
        async () => ({ success: false as const, error: "" }),
        { error: "Riprova", onError },
      );
    });

    expect(toast.error).toHaveBeenCalledWith("Impossibile salvare", {
      description: GENERIC_ERROR,
    });
    expect(onError).toHaveBeenCalledWith("Riprova");
  });

  it("treats an action that returns nothing as a success", async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useAction());

    await act(async () => {
      await result.current.run(async () => undefined, { onSuccess });
    });

    expect(onSuccess).toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("hands a redirect of the action back to Next instead of toasting it", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;replace;/admin;307;",
    });
    navigation.unstable_rethrow.mockImplementationOnce((error: unknown) => {
      throw error;
    });
    const { result } = renderHook(() => useAction());

    // The rethrown redirect escapes the transition: React hands it to the router
    try {
      await act(async () => {
        void result.current.run(async () => {
          throw redirect;
        });
      });
    } catch {
      // the redirect itself
    }

    expect(navigation.unstable_rethrow).toHaveBeenCalledWith(redirect);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

