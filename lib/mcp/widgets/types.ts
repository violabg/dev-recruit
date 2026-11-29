/**
 * Widget models: the presentation-ready data an MCP App widget draws, sent in
 * `structuredContent.widget` of the tool result. Labels, dates and links are
 * resolved on the server, so the widget bundle carries no domain logic.
 * Types only: the browser bundle imports this file too.
 */

/** Colour family of a badge or station, mapped to the stage tokens */
export type WidgetTone =
  | "pending"
  | "progress"
  | "done"
  | "cancelled"
  | "expired"
  | "muted"
  | "warning";

export interface WidgetBadge {
  label: string;
  tone: WidgetTone;
}

/** One row of a list: what, context, when, where to open it */
export interface WidgetRow {
  title: string;
  /** Secondary line, already joined */
  meta: string;
  badge?: WidgetBadge;
  url: string;
  /** Message the widget proposes to send to the assistant for this row */
  ask?: string;
}

/** One station of a flow line */
export interface WidgetStation {
  label: string;
  state: "done" | "current" | "todo";
  /** Count shown under the station (positions: applications per phase) */
  count?: number;
}

/** The queues of Le mie azioni, in the order the board shows them */
export type ActionCenterQueueKey =
  | "triage"
  | "readyForDecision"
  | "withoutSession"
  | "phasesToPrepare"
  | "finalDecisions"
  | "upcomingSessions"
  | "feedbackToWrite";

/** "Le mie azioni" of the token user, with the queues of their actor */
export interface ActionCenterWidget {
  kind: "action-center";
  title: string;
  /** Eyebrow of the band: the actor the queues belong to */
  actorLabel: string;
  queues: {
    key: ActionCenterQueueKey;
    title: string;
    /** Short label of the summary strip */
    short: string;
    empty: string;
    rows: WidgetRow[];
  }[];
  url: string;
}

export interface PositionWidget {
  kind: "position";
  title: string;
  status: WidgetBadge;
  facts: { label: string; value: string }[];
  skills: string[];
  softSkills: string[];
  /** The path of the position, with the applications in each phase */
  pipeline: WidgetStation[];
  /** Phases of the path, each with its preparation state and link */
  phases: WidgetRow[];
  /** Applications in a closed stage (hired, engaged, rejected) */
  closedCount: number;
  applications: WidgetRow[];
  url: string;
}

export interface ApplicationFlowWidget {
  kind: "application-flow";
  candidateName: string;
  positionTitle: string;
  doNotContact: boolean;
  /** Absent for an interviewer: the outcome of the application is not theirs */
  stage?: WidgetBadge;
  stageSince?: string;
  owner: string;
  /** The phase line; empty for a closed application (the badge says it) */
  track: WidgetStation[];
  /**
   * Dashboard page of the final decision, once recorded. The tool result
   * never carries the decision itself: it is read in the dashboard.
   */
  decisionUrl: string | null;
  sessions: WidgetRow[];
  url: string;
}

/**
 * Preview of a draft with its confirmation. The confirm button calls an
 * app-only tool (hidden from the model), so only a person can confirm; the
 * server checks scope and permissions again.
 */
export interface DraftPreviewWidget {
  kind: "draft-preview";
  draft: "position" | "exercise" | "preparation" | "session-questions";
  /** Eyebrow of the band: "Bozza di posizione", "Anteprima esercizio", … */
  eyebrow: string;
  title: string;
  status: WidgetBadge;
  facts: { label: string; value: string }[];
  sections: { title: string; items: string[] }[];
  /** What the confirmation does, in one sentence */
  note: string;
  confirm: {
    label: string;
    tool: string;
    arguments: Record<string, unknown>;
  } | null;
  /** Dashboard page of the draft, once it exists */
  url: string | null;
}

export type WidgetModel =
  | ActionCenterWidget
  | PositionWidget
  | ApplicationFlowWidget
  | DraftPreviewWidget;

export type WidgetKind = WidgetModel["kind"];

// ====================
// REACT WIDGETS (mcp-apps/react)
// ====================

/**
 * Form of a new position, prefilled with what the assistant knows. A person
 * completes it and saves the draft from the widget (create_position_draft),
 * then may publish it (publish_draft, app-only). Same fields and validation
 * as the dashboard form.
 */
export interface PositionFormWidget {
  kind: "position-form";
  prefill: {
    title: string;
    description: string;
    experienceLevel: string;
    skills: string[];
    softSkills: string[];
    contractType: string;
  };
  options: {
    allSkills: { label: string; value: string; category: string }[];
    allSoftSkills: { label: string; value: string }[];
    experienceLevels: string[];
    contractTypes: string[];
  };
  tools: { save: string; publish: string };
  /** Dashboard page of a new position */
  url: string;
}

/**
 * Generation parameters of the exercise of a position phase, the dashboard's fields
 * without the model choice (the assistant writes the questions). The widget
 * sends them to the assistant, which shows the preview (save_exercise_draft);
 * a person saves it from there.
 */
export interface ExerciseFormWidget {
  kind: "exercise-form";
  position: { id: string; title: string; experienceLevel: string; skills: string[] };
  /** The phase that receives the exercise */
  phase: { id: string; name: string; type: string };
  prefill: {
    exerciseTitle: string;
    instructions: string;
    questionCount: number;
    difficulty: number;
    includeMultipleChoice: boolean;
    includeOpenQuestions: boolean;
    includeCodeSnippets: boolean;
    includeBehavioralScenarios: boolean;
    enableTimeLimit: boolean;
    timeLimit: number;
  };
  /** Tool the assistant calls with the questions */
  previewTool: string;
  /** Preparation page of the phase, where its exercise lives */
  url: string;
}

/**
 * Scheduling form of a session for one phase of an application, prefilled
 * with what the assistant knows and the default interviewers of the phase.
 * A person confirms it with "Pianifica" (schedule_session, app-only). No
 * email is sent.
 */
export interface ScheduleFormWidget {
  kind: "schedule-form";
  application: { id: string; candidateName: string; positionTitle: string };
  phase: { applicationPhaseId: string; name: string };
  prefill: {
    /** ISO with offset, or "" when not proposed */
    scheduledAt: string;
    durationMinutes: number;
    meetingUrl: string;
    interviewerIds: string[];
  };
  interviewerOptions: { id: string; name: string; email: string }[];
  /** Phase preparation page when the phase is not prepared yet (a warning, never a block) */
  preparationUrl: string | null;
  /** Session page when the phase already has an active session */
  activeSessionUrl: string | null;
  tools: { schedule: string };
  /** Scheduling page of the dashboard */
  url: string;
}

export type ReactWidgetModel = PositionFormWidget | ExerciseFormWidget | ScheduleFormWidget;
