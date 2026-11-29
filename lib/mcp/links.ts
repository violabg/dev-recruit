/** Deep links from MCP tool results back to the dashboard pages. */

import { APP_URL } from "./config";

const url = (path: string) => `${APP_URL}${path}`;

export const links = {
  actionCenter: () => url("/dashboard"),
  newPosition: () => url("/dashboard/positions/new"),
  position: (positionId: string) => url(`/dashboard/positions/${positionId}`),
  positionQuiz: (positionId: string) =>
    url(`/dashboard/positions/${positionId}`),
  quiz: (quizId: string) => url(`/dashboard/quizzes/${quizId}`),
  application: (applicationId: string) =>
    url(`/dashboard/applications/${applicationId}`),
  applicationDecision: (applicationId: string) =>
    url(`/dashboard/applications/${applicationId}/decision`),
  newSession: (applicationId: string) =>
    url(`/dashboard/applications/${applicationId}/sessions/new`),
  session: (sessionId: string) => url(`/dashboard/sessions/${sessionId}`),
  sessionLive: (sessionId: string) =>
    url(`/dashboard/sessions/${sessionId}/live`),
  sessionFeedback: (sessionId: string) =>
    url(`/dashboard/sessions/${sessionId}/feedback`),
  agenda: () => url("/dashboard/agenda"),
};
