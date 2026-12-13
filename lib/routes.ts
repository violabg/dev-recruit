import type { Route } from "next";

/**
 * Every page URL of the app, written once. Links, redirects, breadcrumbs,
 * cache revalidation and the MCP deep links build their URLs from here.
 *
 * Safe to import from both server and client code.
 */

const route = (path: string) => path as Route;

/** Query string of the defined params, with a leading "?" (or nothing) */
function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const routes = {
  home: () => route("/dashboard"),
  agenda: () => route("/dashboard/agenda"),

  positions: () => route("/dashboard/positions"),
  newPosition: () => route("/dashboard/positions/new"),
  position: (id: string, tab?: string) =>
    route(`/dashboard/positions/${id}${query({ tab })}`),
  positionEdit: (id: string) => route(`/dashboard/positions/${id}/edit`),
  positionPhase: (positionId: string, phaseId: string) =>
    route(`/dashboard/positions/${positionId}/phases/${phaseId}`),

  application: (id: string) => route(`/dashboard/applications/${id}`),
  applicationDecision: (id: string) =>
    route(`/dashboard/applications/${id}/decision`),
  newSession: (applicationId: string, applicationPhaseId?: string) =>
    route(
      `/dashboard/applications/${applicationId}/sessions/new${query({
        phase: applicationPhaseId,
      })}`,
    ),

  candidates: () => route("/dashboard/candidates"),
  newCandidate: (positionId?: string) =>
    route(`/dashboard/candidates/new${query({ positionId })}`),
  candidate: (id: string) => route(`/dashboard/candidates/${id}`),
  candidateEdit: (id: string) => route(`/dashboard/candidates/${id}/edit`),

  exercises: () => route("/dashboard/exercises"),
  exercise: (id: string) => route(`/dashboard/exercises/${id}`),
  exerciseEdit: (id: string) => route(`/dashboard/exercises/${id}/edit`),

  presets: () => route("/dashboard/presets"),
  preset: (id: string) => route(`/dashboard/presets/${id}`),
  presetEdit: (id: string) => route(`/dashboard/presets/${id}/edit`),

  session: (id: string) => route(`/dashboard/sessions/${id}`),
  sessionLive: (id: string) => route(`/dashboard/sessions/${id}/live`),
  sessionFeedback: (id: string) => route(`/dashboard/sessions/${id}/feedback`),

  profile: () => route("/dashboard/profile"),
  profileEdit: () => route("/dashboard/profile/edit"),
  settingsMcp: () => route("/dashboard/settings/mcp"),

  recruiting: () => route("/recruiting"),
  publicPosition: (id: string) => route(`/recruiting/positions/${id}`),

  admin: {
    home: () => route("/admin"),
    users: () => route("/admin/users"),
    newUser: () => route("/admin/users/new"),
    user: (id: string) => route(`/admin/users/${id}`),
    positions: () => route("/admin/positions"),
    position: (id: string) => route(`/admin/positions/${id}`),
    candidates: () => route("/admin/candidates"),
    candidate: (id: string) => route(`/admin/candidates/${id}`),
    applications: () => route("/admin/applications"),
    application: (id: string) => route(`/admin/applications/${id}`),
    decisions: () => route("/admin/decisions"),
    decision: (id: string) => route(`/admin/decisions/${id}`),
    sessions: () => route("/admin/sessions"),
    session: (id: string) => route(`/admin/sessions/${id}`),
    feedbacks: () => route("/admin/feedbacks"),
    feedback: (id: string) => route(`/admin/feedbacks/${id}`),
    exercises: () => route("/admin/exercises"),
    exercise: (id: string) => route(`/admin/exercises/${id}`),
    questions: () => route("/admin/questions"),
    question: (id: string) => route(`/admin/questions/${id}`),
    reasons: () => route("/admin/reasons"),
    newReason: () => route("/admin/reasons/new"),
    reason: (id: string) => route(`/admin/reasons/${id}`),
    pathTemplates: () => route("/admin/path-templates"),
    newPathTemplate: () => route("/admin/path-templates/new"),
    pathTemplate: (id: string) => route(`/admin/path-templates/${id}`),
    history: () => route("/admin/history"),
  },
} as const;
