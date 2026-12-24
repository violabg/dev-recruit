import { QUEUE_ANCHOR, type QueueKey } from "@/lib/presentation/action-queues";
import { routes } from "@/lib/routes";
import {
  ALICE_APPLICATION_ID,
  DIEGO_APPLICATION_ID,
  ELISA_APPLICATION_ID,
  HR_DEMO_DRAFT_PHASE_TECH_ID,
  HR_DEMO_DRAFT_POSITION_ID,
  HR_DEMO_MAIN_POSITION_ID,
  HR_DEMO_SECONDARY_POSITION_ID,
  MARTA_APPLICATION_ID,
  NORA_APPLICATION_ID,
  NORA_SESSION_ID,
  SOFIA_APPLICATION_ID,
} from "./scenario-info";

export const SOFIA_APPLICATION = routes.application(SOFIA_APPLICATION_ID);
export const DIEGO_APPLICATION = routes.application(DIEGO_APPLICATION_ID);
export const ALICE_APPLICATION = routes.application(ALICE_APPLICATION_ID);
export const ELISA_APPLICATION = routes.application(ELISA_APPLICATION_ID);
export const NORA_APPLICATION = routes.application(NORA_APPLICATION_ID);
export const NORA_SESSION = routes.session(NORA_SESSION_ID);
export const NORA_SESSION_LIVE = routes.sessionLive(NORA_SESSION_ID);
export const NORA_SESSION_FEEDBACK = routes.sessionFeedback(NORA_SESSION_ID);
export const DRAFT_POSITION_PATH = routes.position(
  HR_DEMO_DRAFT_POSITION_ID,
  "percorso",
);
export const DRAFT_TECH_PHASE = routes.positionPhase(
  HR_DEMO_DRAFT_POSITION_ID,
  HR_DEMO_DRAFT_PHASE_TECH_ID,
);

const summary = (key: QueueKey) => `a[href="#${QUEUE_ANCHOR[key]}"]`;
const heading = (key: QueueKey) => `#${QUEUE_ANCHOR[key]}-title`;
const appLink = (applicationId: string) =>
  `a[href="${routes.application(applicationId)}"]`;

/**
 * Explicit selectors for repeated, composite, or critical demo targets.
 * Prefer stable `data-demo-target` or semantic href/id selectors so highlights
 * never drift with copy changes or fall back to the wrong row/vacancy.
 */
export const DEMO_TARGETS = {
  // Generic / shared controls
  advance: "button",
  candidatesTab: '[data-demo-target="tab-candidati"], [role="tab"]',
  pathTab: '[data-demo-target="tab-percorso"], [role="tab"]',
  assistant: 'button[aria-label="Assistente AI"]',
  assistantRevert: '[data-demo-target="assistant-revert"]',

  // Chapter 1: Draft position, phases, AI preparation, exercise, publish
  positionExtras: '[data-demo-target="position-extras-trigger"]',
  addPhaseForm: '[data-demo-target="add-phase-form"]',
  addPhaseSubmit: '[data-demo-target="add-phase-submit"]',
  prepareFirstPhase: '[data-demo-target="prepare-first-phase"]',
  phaseAiGenerate: '[data-demo-target="phase-ai-generate"]',
  phaseInterviewers: '[data-demo-target="phase-interviewers"]',
  phaseSavePreparation: '[data-demo-target="phase-save-preparation"]',
  phaseCopyExercise: '[data-demo-target="phase-copy-exercise"]',
  phaseCreateExercise: '[data-demo-target="phase-create-exercise"]',
  phaseNextStep: '[data-demo-target="phase-next-step"]',
  publishPosition: '[data-demo-target="publish-position"]',
  exercisesCreateForPhase: '[data-demo-target="exercises-create-for-phase"]',

  // Chapter 2: Public apply & manual CV & Sofia triage
  openBackend: `[data-demo-position-trigger="${HR_DEMO_MAIN_POSITION_ID}"]`,
  openIntegration: `[data-demo-position-trigger="${HR_DEMO_SECONDARY_POSITION_ID}"]`,
  applyBackend: `[data-apply-position="${HR_DEMO_MAIN_POSITION_ID}"]`,
  applyIntegration: `[data-apply-position="${HR_DEMO_SECONDARY_POSITION_ID}"]`,
  positions: '[aria-labelledby="positionIds-label"][role="toolbar"]',

  // Chapter 5: exercise answers and AI scoring
  lastAnswerPoints: '[role=radiogroup][aria-label^="Punti domanda 4"]',
  exerciseDetail: '[data-demo-target="exercise-detail"]',

  // Action center counters & headings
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

  // Specific candidate rows across queues and board
  triageSofia: `#${QUEUE_ANCHOR.triage} ${appLink(SOFIA_APPLICATION_ID)}`,
  waitingSofia: `#${QUEUE_ANCHOR.waitingForFeedback} ${appLink(SOFIA_APPLICATION_ID)}`,
  upcomingSofia: `#${QUEUE_ANCHOR.upcomingSessions} a[data-application-id="${SOFIA_APPLICATION_ID}"]`,
  feedbackSofia: `#${QUEUE_ANCHOR.feedbackToWrite} a[data-application-id="${SOFIA_APPLICATION_ID}"]`,
  upcomingMarta: `#${QUEUE_ANCHOR.upcomingSessions} a[data-application-id="${MARTA_APPLICATION_ID}"]`,
  waitingDiego: `#${QUEUE_ANCHOR.waitingForFeedback} ${appLink(DIEGO_APPLICATION_ID)}`,
  feedbackDiego: `#${QUEUE_ANCHOR.feedbackToWrite} a[data-application-id="${DIEGO_APPLICATION_ID}"]`,
  readyAlice: `#${QUEUE_ANCHOR.readyForDecision} ${appLink(ALICE_APPLICATION_ID)}`,
  decisionElisa: `#${QUEUE_ANCHOR.finalDecisions} ${appLink(ELISA_APPLICATION_ID)}`,
  boardSofia: `[role=tabpanel] ${appLink(SOFIA_APPLICATION_ID)}`,
  sofiaBadge: `[role=tabpanel] ${appLink(SOFIA_APPLICATION_ID)} [data-slot=badge]`,
} as const;

export type DemoTargetKey = keyof typeof DEMO_TARGETS;

/** Keep the target key with its occurrence, including in highlight replies. */
export function target(label: string, key: DemoTargetKey) {
  return `«${label}|${key}»`;
}

/** Plain target token without guillemets, used for progressive auto-highlight. */
export function targetToken(label: string, key?: DemoTargetKey): string {
  return key ? `${label}|${key}` : label;
}
