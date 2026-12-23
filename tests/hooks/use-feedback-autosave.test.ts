import { act, renderHook, waitFor } from "@testing-library/react";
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
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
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

  it("serializes the latest edit before handing off to feedback", async () => {
    let finish!: () => void;
    const save = vi.fn().mockImplementationOnce(
      () => new Promise<void>((resolve) => { finish = resolve; }),
    ).mockResolvedValue(undefined);
    const { result } = renderHook(() => useFeedbackAutosave<string>(save));
    act(() => result.current.schedule("prima"));
    expect(result.current.status).toBe("saving");
    await act(async () => {
      const first = result.current.flush();
      result.current.schedule("seconda");
      const next = result.current.flush();
      expect(save).toHaveBeenCalledTimes(1);
      finish();
      expect(await next).toBe(true);
      await first;
    });
    expect(save.mock.calls).toEqual([["prima"], ["seconda"]]);
    expect(result.current.status).toBe("saved");
  });

  it("keeps a failed draft available for retry", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(undefined);
    const { result } = renderHook(() => useFeedbackAutosave<string>(save));
    await act(async () => {
      result.current.schedule("nota");
      expect(await result.current.flush()).toBe(false);
    });
    expect(result.current.status).toBe("error");
    await act(async () => { expect(await result.current.flush()).toBe(true); });
    expect(save.mock.calls).toEqual([["nota"], ["nota"]]);
  });

  it("does not save when nothing was scheduled", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    renderHook(() => useFeedbackAutosave(save, 10));
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(save).not.toHaveBeenCalled();
  });

  it("saves a pending edit once when the page is left", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, unmount } = renderHook(() =>
      useFeedbackAutosave(save, 30),
    );
    result.current.schedule({ notes: "bozza" });
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(save).toHaveBeenCalledExactlyOnceWith({ notes: "bozza" });
  });
});
