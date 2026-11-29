import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useFeedbackAutosave } from "@/hooks/use-feedback-autosave";

describe("useFeedbackAutosave", () => {
  it("saves the last change after the debounce", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useFeedbackAutosave(save, 20));

    result.current.schedule({ notes: "prima" });
    result.current.schedule({ notes: "seconda" });

    await waitFor(() => expect(save).toHaveBeenCalledTimes(1), {
      timeout: 1000,
    });
    expect(save).toHaveBeenCalledWith({ notes: "seconda" });
    await waitFor(() => expect(result.current.status).toBe("saved"));
  });

  it("reports saving then saved", async () => {
    let resolveSave: (() => void) | undefined;
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const { result } = renderHook(() => useFeedbackAutosave(save, 10));

    result.current.schedule({ notes: "bozza" });

    await waitFor(() => expect(result.current.status).toBe("saving"), {
      timeout: 1000,
    });
    resolveSave?.();
    await waitFor(() => expect(result.current.status).toBe("saved"));
  });

  it("reports the error status when the save rejects", async () => {
    const save = vi.fn().mockRejectedValue(new Error("Non partecipi a questa sessione"));
    const { result } = renderHook(() => useFeedbackAutosave(save, 10));

    result.current.schedule({ notes: "bozza" });

    await waitFor(() => expect(result.current.status).toBe("error"), {
      timeout: 1000,
    });
  });

  it("does not save when nothing was scheduled", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    renderHook(() => useFeedbackAutosave(save, 10));
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(save).not.toHaveBeenCalled();
  });

  it("ignores the pending timer after unmount", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, unmount } = renderHook(() =>
      useFeedbackAutosave(save, 30),
    );
    result.current.schedule({ notes: "bozza" });
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(save).not.toHaveBeenCalled();
  });
});
