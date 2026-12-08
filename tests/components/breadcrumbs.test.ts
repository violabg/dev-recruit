import type { Route } from "next";
import {
  applicationTrail,
  decisionTrail,
  positionTrail,
  sectionTrail,
  sessionTrail,
} from "@/components/breadcrumbs";
import { routes } from "@/lib/routes";
import { describe, expect, it } from "vitest";

const position = { id: "p1", title: "Senior Frontend Developer" };

const application = {
  id: "app-1",
  candidateName: "Luca Bianchi",
  position,
};

describe("positionTrail", () => {
  it("roots the trail in Posizioni and shows the real title", () => {
    expect(positionTrail(position)).toEqual([
      { label: "Posizioni", href: "/dashboard/positions" },
      { label: "Senior Frontend Developer" },
    ]);
  });

  it("links the title when a tail follows it", () => {
    expect(positionTrail(position, { label: "Modifica" })).toEqual([
      { label: "Posizioni", href: "/dashboard/positions" },
      { label: "Senior Frontend Developer", href: "/dashboard/positions/p1" },
      { label: "Modifica" },
    ]);
  });

  it("drops the href of the last step of a longer tail", () => {
    expect(
      positionTrail(position, { label: "Fasi" }, { label: "Nuovo" }),
    ).toEqual([
      { label: "Posizioni", href: "/dashboard/positions" },
      { label: "Senior Frontend Developer", href: "/dashboard/positions/p1" },
      { label: "Fasi" },
      { label: "Nuovo" },
    ]);
  });
});

describe("applicationTrail", () => {
  it("adds the candidate name and keeps the position linked", () => {
    expect(applicationTrail(application)).toEqual([
      { label: "Posizioni", href: "/dashboard/positions" },
      { label: "Senior Frontend Developer", href: "/dashboard/positions/p1" },
      { label: "Luca Bianchi" },
    ]);
  });

  it("links the candidate when a tail follows", () => {
    expect(applicationTrail(application, { label: "Storia" })).toEqual([
      { label: "Posizioni", href: "/dashboard/positions" },
      { label: "Senior Frontend Developer", href: "/dashboard/positions/p1" },
      { label: "Luca Bianchi", href: "/dashboard/applications/app-1" },
      { label: "Storia" },
    ]);
  });
});

describe("decisionTrail", () => {
  it("ends the application trail with the decision", () => {
    expect(decisionTrail(application)).toEqual([
      { label: "Posizioni", href: "/dashboard/positions" },
      { label: "Senior Frontend Developer", href: "/dashboard/positions/p1" },
      { label: "Luca Bianchi", href: "/dashboard/applications/app-1" },
      { label: "Decisione" },
    ]);
  });
});

describe("sessionTrail", () => {
  it("goes from the position to the linked phase preparation and the session, without the candidate", () => {
    expect(
      sessionTrail({
        sessionId: "sess-1",
        positionId: "p1",
        positionTitle: "Senior Frontend Developer",
        positionPhaseId: "ph1",
        phaseName: "Tecnico",
      }),
    ).toEqual([
      { label: "Posizioni", href: "/dashboard/positions" },
      { label: "Senior Frontend Developer", href: "/dashboard/positions/p1" },
      {
        label: "Tecnico",
        href: routes.positionPhase("p1", "ph1"),
      },
      { label: "Sessione" },
    ]);
  });

  it("keeps the session label as the last, unlinked step", () => {
    const trail = sessionTrail({
      sessionId: "sess-1",
      positionId: "p1",
      positionTitle: "Senior Frontend Developer",
      positionPhaseId: "ph1",
      phaseName: "Tecnico",
    });
    expect(trail.at(-1)).toEqual({ label: "Sessione" });
    expect(trail.at(-1)).not.toHaveProperty("href");
  });
});

describe("sectionTrail", () => {
  it("shows the section as the current page when there is no tail", () => {
    expect(
      sectionTrail({ label: "Esercizi", href: "/dashboard/exercises" }),
    ).toEqual([{ label: "Esercizi" }]);
  });

  it("links the section when a tail follows and drops the last href", () => {
    expect(
      sectionTrail({ label: "Esercizi", href: "/dashboard/exercises" }, {
        label: "Esercizio React",
        href: "/dashboard/exercises/q1" as Route,
      }),
    ).toEqual([
      { label: "Esercizi", href: "/dashboard/exercises" },
      { label: "Esercizio React" },
    ]);
  });
});

describe("real labels", () => {
  it("never shows the generic word Dettaglio", () => {
    const trails = [
      positionTrail(position),
      positionTrail(position, { label: "Modifica" }),
      applicationTrail(application),
      applicationTrail(application, { label: "Storia" }),
      decisionTrail(application),
      sessionTrail({
        sessionId: "sess-1",
        positionId: "p1",
        positionTitle: "Senior Frontend Developer",
        positionPhaseId: "ph1",
        phaseName: "Tecnico",
      }),
      sectionTrail({ label: "Candidati", href: "/dashboard/candidates" }),
    ];

    for (const trail of trails) {
      for (const crumb of trail) {
        expect(crumb.label).not.toBe("Dettaglio");
      }
    }
  });
});
