/** Deep links from MCP tool results back to the dashboard pages. */

import { routes } from "@/lib/routes";
import { APP_URL } from "./config";

const url = (path: string) => `${APP_URL}${path}`;

export const links = {
  actionCenter: () => url(routes.home()),
  newPosition: () => url(routes.newPosition()),
  position: (positionId: string) => url(routes.position(positionId)),
  /** The Percorso tab: the phases of the position with their preparation */
  positionPath: (positionId: string) =>
    url(routes.position(positionId, "percorso")),
  phasePreparation: (positionId: string, positionPhaseId: string) =>
    url(routes.positionPhase(positionId, positionPhaseId)),
  exercise: (exerciseId: string) => url(routes.exercise(exerciseId)),
  application: (applicationId: string) =>
    url(routes.application(applicationId)),
  applicationDecision: (applicationId: string) =>
    url(routes.applicationDecision(applicationId)),
  newSession: (applicationId: string, applicationPhaseId: string) =>
    url(routes.newSession(applicationId, applicationPhaseId)),
  session: (sessionId: string) => url(routes.session(sessionId)),
  sessionLive: (sessionId: string) => url(routes.sessionLive(sessionId)),
  sessionFeedback: (sessionId: string) =>
    url(routes.sessionFeedback(sessionId)),
  agenda: () => url(routes.agenda()),
};
