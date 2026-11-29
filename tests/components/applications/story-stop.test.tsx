import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StoryStop } from "@/app/dashboard/applications/[id]/story-stop";
import type { StoryStop as StoryStopModel } from "@/lib/utils/application-story";

const current: StoryStopModel = {
  key: "phase-ap-1",
  kind: "phase",
  state: "current",
  title: "Tecnico",
  summary: "Sessione pianificata · 18 nov",
};

const done: StoryStopModel = {
  key: "triage",
  kind: "triage",
  state: "done",
  title: "Triage",
  summary: "In selezione",
};

const future: StoryStopModel = {
  key: "decision",
  kind: "decision",
  state: "future",
  title: "Decisione",
  summary: "L'esito finale",
  unlockCondition: "Si sblocca con Avanti sull'ultima fase",
};

describe("StoryStop", () => {
  it("renders the current stop as an open card with its body", () => {
    render(
      <ol>
        <StoryStop stop={current} defaultOpen>
          <p>Corpo della fase</p>
        </StoryStop>
      </ol>,
    );

    expect(screen.getByText("Tecnico")).toBeInTheDocument();
    expect(screen.getByText("Corpo della fase")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders a done stop as a row that opens on Apri", () => {
    render(
      <ol>
        <StoryStop stop={done}>
          <p>Corpo del triage</p>
        </StoryStop>
      </ol>,
    );

    const trigger = screen.getByRole("button", { name: /Apri/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Corpo del triage")).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByText("Corpo del triage")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Chiudi/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("opens a done stop by default when asked", () => {
    render(
      <ol>
        <StoryStop stop={done} defaultOpen>
          <p>Corpo del triage</p>
        </StoryStop>
      </ol>,
    );

    expect(screen.getByText("Corpo del triage")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Chiudi/ })).toBeInTheDocument();
  });

  it("renders a future stop with the condition that unlocks it", () => {
    render(
      <ol>
        <StoryStop stop={future} />
      </ol>,
    );

    expect(screen.getByText("Decisione")).toBeInTheDocument();
    expect(
      screen.getByText("Si sblocca con Avanti sull'ultima fase"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
