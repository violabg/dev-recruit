import { QUEUE_ANCHOR, type QueueKey } from "@/lib/presentation/action-queues";
import { routes } from "@/lib/routes";
import {
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_SECONDARY_POSITION_ID,
  SOFIA_APPLICATION_ID,
} from "./scenario-info";

export const SOFIA_APPLICATION = routes.application(SOFIA_APPLICATION_ID);

const summary = (key: QueueKey) => `a[href="#${QUEUE_ANCHOR[key]}"]`;
const heading = (key: QueueKey) => `#${QUEUE_ANCHOR[key]}-title`;
const sofia = `a[href="${SOFIA_APPLICATION}"]`;

/** Repeated labels have a specific destination. Never fall back to another
 * vacancy, queue or navigation link if that destination isn't visible. */
export const DEMO_TARGETS = {
  advance: "button",
  candidatesTab: '[role="tab"]',
  applyBackend: `[data-apply-position="${HR_DEMO_MAIN_POSITION_ID}"]`,
  applyIntegration: `[data-apply-position="${HR_DEMO_SECONDARY_POSITION_ID}"]`,
  positions: '[aria-labelledby="positionIds-label"][role="toolbar"]',
  triageCount: summary("triage"),
  readyCount: summary("readyForDecision"),
  unscheduledCount: summary("withoutSession"),
  preparationCount: summary("phasesToPrepare"),
  decisionCount: summary("finalDecisions"),
  triage: heading("triage"),
  decisions: heading("finalDecisions"),
  sessions: heading("upcomingSessions"),
  waiting: heading("waitingForFeedback"),
  feedback: heading("feedbackToWrite"),
  triageSofia: `#${QUEUE_ANCHOR.triage} ${sofia}`,
  waitingSofia: `#${QUEUE_ANCHOR.waitingForFeedback} ${sofia}`,
  upcomingSofia: `#${QUEUE_ANCHOR.upcomingSessions} a[data-application-id="${SOFIA_APPLICATION_ID}"]`,
  feedbackSofia: `#${QUEUE_ANCHOR.feedbackToWrite} a[data-application-id="${SOFIA_APPLICATION_ID}"]`,
  boardSofia: `[role=tabpanel] ${sofia}`,
  sofiaBadge: `[role=tabpanel] ${sofia} [data-slot=badge]`,
  assistant: 'button[aria-label="Assistente AI"]',
} as const;

/** Keep the target key with its occurrence, including in highlight replies. */
export function target(label: string, key: keyof typeof DEMO_TARGETS) {
  return `«${label}|${key}»`;
}
