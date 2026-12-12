import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StreamingSummary } from "@/components/applications/triage/streaming-summary";
import { syncResumeEvaluationAction } from "@/lib/actions/evaluations";
import { toast } from "@/components/ui/toast";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

vi.mock("@/lib/actions/evaluations", () => ({
  syncResumeEvaluationAction: vi.fn(),
}));
vi.mock("@/components/ui/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
afterEach(() => vi.unstubAllGlobals());

function generate() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response('{"fitScore":80}')),
  );
  render(<StreamingSummary candidateId="c" positionId="p" hasResume />);
  fireEvent.click(screen.getByRole("button", { name: /Genera sintesi/ }));
}

it("uses the stored ten-point score exactly once", async () => {
  vi.mocked(syncResumeEvaluationAction).mockResolvedValue({
    success: true,
    evaluation: {
      id: "e",
      fitScore: 8,
      strengths: [],
      weaknesses: [],
      evaluation: "Sintesi",
    },
  });
  generate();
  expect(await screen.findByText("Affinità CV: 8/10")).toBeVisible();
  expect(toast.success).toHaveBeenCalledOnce();
});

it("allows retry instead of announcing an unsaved assessment", async () => {
  vi.mocked(syncResumeEvaluationAction).mockResolvedValue({
    success: true,
    evaluation: null,
  });
  generate();
  await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
  expect(toast.success).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: /Genera sintesi/ })).toBeEnabled();
});
