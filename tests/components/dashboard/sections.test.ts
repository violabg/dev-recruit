import {
  isAdminAreaPathname,
  NAV_BY_ACTOR,
  navGroupsFor,
  SECTIONS,
  sidebarGroupsFor,
} from "@/components/dashboard/sections";
import { describe, expect, it } from "vitest";

describe("sections", () => {
  it("points the users entry at the admin area", () => {
    expect(SECTIONS.users.href).toBe("/admin/users");
    expect(SECTIONS.users.label).toBe("Utenti");
  });

  it("labels the shared configuration entries", () => {
    expect(SECTIONS.settings.label).toBe("Dati di riferimento");
    expect(SECTIONS.settings.href).toBe("/dashboard/settings/reference-data");
    expect(SECTIONS.mcp.label).toBe("MCP");
    expect(SECTIONS.mcp.href).toBe("/dashboard/settings/mcp");
    expect(SECTIONS.exercises.label).toBe("Esercizi");
    expect(SECTIONS.agenda.label).toBe("Agenda");
    expect(SECTIONS.applications.label).toBe("Candidature");
  });

  it("labels the admin lists in Italian", () => {
    expect(SECTIONS.adminHome.label).toBe("Area admin");
    expect(SECTIONS.adminPathTemplates.label).toBe("Modelli di percorso");
    expect(SECTIONS.adminSessions.label).toBe("Sessioni");
    expect(SECTIONS.adminFeedbacks.label).toBe("Riscontri");
    expect(SECTIONS.adminDecisions.label).toBe("Decisioni");
    expect(SECTIONS.adminQuestions.label).toBe("Domande");
    expect(SECTIONS.adminReasons.label).toBe("Motivi");
    expect(SECTIONS.adminReasons.href).toBe("/admin/reasons");
  });
});

describe("sidebar per actor", () => {
  it("gives the Responsabile the work-area flow", () => {
    const groups = navGroupsFor("owner");

    expect(groups).toHaveLength(2);
    expect(groups[0].label).toBeUndefined();
    expect(groups[0].items.map((item) => item.key)).toEqual([
      "overview",
      "positions",
      "candidates",
      "agenda",
    ]);
    expect(groups[1].label).toBe("Libreria");
    expect(groups[1].items.map((item) => item.key)).toEqual([
      "exercises",
      "presets",
      "settings",
    ]);
  });

  it("gives the Intervistatore his actions, the positions and the agenda", () => {
    const groups = navGroupsFor("interviewer");

    expect(groups).toHaveLength(2);
    expect(groups[0].items.map((item) => item.key)).toEqual([
      "overview",
      "positions",
      "agenda",
    ]);
    expect(groups[1].label).toBe("Libreria");
    expect(groups[1].items.map((item) => item.key)).toEqual([
      "exercises",
      "presets",
      "settings",
    ]);
  });

  it("gives the Amministratore the admin lists and the configuration", () => {
    const groups = navGroupsFor("admin");

    expect(groups).toHaveLength(2);
    expect(groups[0].label).toBe("Elenchi");
    expect(groups[0].items.map((item) => item.key)).toEqual([
      "users",
      "adminPositions",
      "adminPathTemplates",
      "adminCandidates",
      "adminApplications",
      "adminSessions",
      "adminFeedbacks",
      "adminDecisions",
      "adminExercises",
      "adminQuestions",
      "adminReasons",
    ]);
    expect(groups[1].label).toBe("Configurazione");
    expect(groups[1].items.map((item) => item.key)).toEqual([
      "presets",
      "settings",
      "mcp",
    ]);
  });

  it("lists every entry of an actor in exactly one group", () => {
    for (const groups of Object.values(NAV_BY_ACTOR)) {
      const keys = groups.flatMap((group) =>
        group.items.map((item) => item.key),
      );
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("keeps the admin area out of the work-area actors", () => {
    const ownerKeys = NAV_BY_ACTOR.owner.flatMap((group) =>
      group.items.map((item) => item.key),
    );
    const interviewerKeys = NAV_BY_ACTOR.interviewer.flatMap((group) =>
      group.items.map((item) => item.key),
    );

    for (const key of ownerKeys) {
      expect(key.startsWith("admin")).toBe(false);
    }
    for (const key of interviewerKeys) {
      expect(key.startsWith("admin")).toBe(false);
    }
  });

  it("has no section without a route", () => {
    expect(SECTIONS).not.toHaveProperty("exerciseAttempts");
  });

  it("no longer marks a section as admin only", () => {
    for (const section of Object.values(SECTIONS)) {
      expect(section).not.toHaveProperty("adminOnly");
    }
  });

  it("switches admin sidebar groups between the admin area and the dashboard", () => {
    expect(isAdminAreaPathname("/admin")).toBe(true);
    expect(isAdminAreaPathname("/admin/users")).toBe(true);
    expect(isAdminAreaPathname("/dashboard/settings/mcp")).toBe(true);
    expect(isAdminAreaPathname("/dashboard")).toBe(false);
    expect(isAdminAreaPathname("/dashboard/positions")).toBe(false);

    expect(sidebarGroupsFor("admin", "/admin")).toEqual(NAV_BY_ACTOR.admin);
    expect(sidebarGroupsFor("admin", "/admin/users")).toEqual(
      NAV_BY_ACTOR.admin,
    );
    expect(sidebarGroupsFor("admin", "/dashboard/settings/mcp")).toEqual(
      NAV_BY_ACTOR.admin,
    );
    expect(sidebarGroupsFor("admin", "/dashboard")).toEqual(NAV_BY_ACTOR.owner);
    expect(sidebarGroupsFor("admin", "/dashboard/positions")).toEqual(
      NAV_BY_ACTOR.owner,
    );
    expect(sidebarGroupsFor("owner", "/admin")).toEqual(NAV_BY_ACTOR.owner);
    expect(sidebarGroupsFor("interviewer", "/dashboard")).toEqual(
      NAV_BY_ACTOR.interviewer,
    );
  });
});
