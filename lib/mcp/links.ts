/** Deep links from MCP tool results back to the dashboard pages. */

import { APP_URL } from "./config";

const url = (path: string) => `${APP_URL}${path}`;

export const links = {
  actionCenter: () => url("/dashboard"),
  newPosition: () => url("/dashboard/positions/new"),
  position: (positionId: string) => url(`/dashboard/positions/${positionId}`),
  /** The Percorso tab: the phases of the position with their preparation */
  positionPath: (positionId: string) =>
    url(`/dashboard/positions/${positionId}?tab=percorso`),
  phasePreparation: (positionId: string, positionPhaseId: string) =>
    url(`/dashboard/positions/${positionId}/phases/${positionPhaseId}`),
  exercise: (exerciseId: string) => url(`/dashboard/exercises/${exerciseId}`),
  application: (applicationId: string) =>
    url(`/dashboard/applications/${applicationId}`),
  applicationDecision: (applicationId: string) =>
    url(`/dashboard/applications/${applicationId}/decision`),
  newSession: (applicationId: string, applicationPhaseId: string) =>
    url(
      `/dashboard/applications/${applicationId}/sessions/new?phase=${applicationPhaseId}`,
    ),
  session: (sessionId: string) => url(`/dashboard/sessions/${sessionId}`),
  sessionLive: (sessionId: string) =>
    url(`/dashboard/sessions/${sessionId}/live`),
  sessionFeedback: (sessionId: string) =>
    url(`/dashboard/sessions/${sessionId}/feedback`),
  agenda: () => url("/dashboard/agenda"),
};
