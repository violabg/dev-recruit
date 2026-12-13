import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AssistantPlan } from "@/lib/schemas/assistant-plan";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  executeStep: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
  usePathname: () => "/dashboard",
  unstable_rethrow: vi.fn(),
}));

vi.mock("@/lib/actions/assistant-plan", () => ({
  executeAssistantPlanStepAction: mocks.executeStep,
}));

import { AssistantPlanCard } from "@/components/dashboard/assistant-plan-card";

const samplePlan: AssistantPlan = {
  title: "Nuova posizione Frontend e associazione candidato",
  summary: "Crea la posizione, la pubblica e associa Mario Rossi.",
  steps: [
    {
      id: "s1",
      label: "Crea posizione «Frontend Developer»",
      details: ["Percorso: Assunzione standard"],
      action: "create_position",
      params: {
        title: "Frontend Developer",
        engagementType: "internal",
        pathTemplateId: "tpl-1",
      },
    },
    {
      id: "s2",
      label: "Pubblica la posizione",
      action: "publish_position",
      params: { positionId: "$step:s1.positionId" },
    },
    {
      id: "s3",
      label: "Associa Mario Rossi alla posizione",
      warning: "Mario Rossi ha il flag Non ricontattare.",
      action: "add_candidates_to_position",
      params: {
        positionId: "$step:s1.positionId",
        candidateIds: ["cand-1"],
      },
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AssistantPlanCard", () => {
  it("renders all steps and warnings without executing until approved", () => {
    render(<AssistantPlanCard plan={samplePlan} />);

    expect(
      screen.getByText("Nuova posizione Frontend e associazione candidato"),
    ).toBeInTheDocument();
    expect(screen.getByText("0/3")).toBeInTheDocument();
    expect(
      screen.getByText("Mario Rossi ha il flag Non ricontattare."),
    ).toBeInTheDocument();
    expect(mocks.executeStep).not.toHaveBeenCalled();
  });

  it("executes all steps in order, forwards prior outputs, and navigates on completion", async () => {
    mocks.executeStep
      .mockResolvedValueOnce({
        success: true,
        stepId: "s1",
        summary: "Posizione creata in bozza.",
        path: "/dashboard/positions/pos-1?tab=percorso",
        data: { positionId: "pos-1", phases: [] },
      })
      .mockResolvedValueOnce({
        success: true,
        stepId: "s2",
        summary: "Posizione pubblicata.",
        path: "/dashboard/positions/pos-1",
        data: { positionId: "pos-1" },
      })
      .mockResolvedValueOnce({
        success: true,
        stepId: "s3",
        summary: "1 candidato associato.",
        path: "/dashboard/applications/app-1",
        data: { positionId: "pos-1", applicationId: "app-1" },
      });

    render(<AssistantPlanCard plan={samplePlan} />);

    fireEvent.click(screen.getByRole("button", { name: /Avvia piano/i }));

    await waitFor(() => {
      expect(screen.getByText("3/3")).toBeInTheDocument();
    });

    expect(mocks.executeStep).toHaveBeenCalledTimes(3);
    expect(mocks.executeStep.mock.calls[1][0].priorOutputs).toEqual({
      s1: { positionId: "pos-1", phases: [] },
    });
    expect(mocks.executeStep.mock.calls[2][0].priorOutputs).toEqual({
      s1: { positionId: "pos-1", phases: [] },
      s2: { positionId: "pos-1" },
    });
    expect(mocks.push).toHaveBeenCalledWith("/dashboard/applications/app-1");
    expect(screen.getByText("Tutti i passaggi completati")).toBeInTheDocument();
  });

  it("supports single-step execution and stops cleanly when a step fails", async () => {
    mocks.executeStep
      .mockResolvedValueOnce({
        success: true,
        stepId: "s1",
        summary: "Posizione creata.",
        path: "/dashboard/positions/pos-1",
        data: { positionId: "pos-1" },
      })
      .mockResolvedValueOnce({
        success: false,
        error: "Stato non valido",
      });

    render(<AssistantPlanCard plan={samplePlan} />);

    fireEvent.click(screen.getByRole("button", { name: /Un passo/i }));

    await waitFor(() => {
      expect(screen.getByText("1/3")).toBeInTheDocument();
    });
    expect(mocks.executeStep).toHaveBeenCalledTimes(1);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Riprendi piano/i }));

    await waitFor(() => {
      expect(screen.getByText("Stato non valido")).toBeInTheDocument();
    });
    // Halts at failing step s2; s3 is not attempted.
    expect(mocks.executeStep).toHaveBeenCalledTimes(2);
  });
});
