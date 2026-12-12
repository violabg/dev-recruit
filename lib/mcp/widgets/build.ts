/**
 * Builders of the widget models (see ./types). They reuse the presentation
 * maps of the dashboard (labels, stage colours) and the MCP deep links, so a
 * widget shows the same words and colours as the app.
 */

import { fullName } from "@/lib/presentation/person";
import { phaseProgressLabel } from "@/lib/presentation/application-phase";
import { getApplicationStagePresentation } from "@/lib/presentation/application-stage";
import {
  QUEUE_TITLES,
  queuesForActor,
} from "@/lib/presentation/action-queues";
import {
  PHASE_TYPE_LABEL,
  UNPREPARED_PHASE_LABEL,
} from "@/lib/presentation/phase";
import {
  ENGAGEMENT_TYPE_LABEL,
  getPositionStatusPresentation,
} from "@/lib/presentation/position-status";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { ACTOR_TYPE_LABEL } from "@/lib/presentation/user";
import type {
  ActionCenterForUser,
  ApplicationCard,
  ApplicationDetail,
} from "@/lib/data/applications";
import type { PositionPhaseRow } from "@/lib/data/position-phases";
import type { ActorType, Position } from "@/lib/prisma/client";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { links } from "../links";
import type {
  ActionCenterQueueKey,
  ActionCenterWidget,
  ApplicationFlowWidget,
  PositionWidget,
  WidgetBadge,
  WidgetRow,
  WidgetStation,
  WidgetTone,
} from "./types";

const TONES: readonly WidgetTone[] = [
  "pending",
  "progress",
  "done",
  "cancelled",
  "expired",
  "warning",
];

/** Tone of a presentation class list, using the shared stage tokens. */
export function toneOf(classes: string): WidgetTone {
  const stage = /\bbg-stage-([a-z]+)/.exec(classes)?.[1];
  if (stage && TONES.includes(stage as WidgetTone)) return stage as WidgetTone;
  if (/\bbg-success\b|\bbg-success\//.test(classes)) return "done";
  if (/\bbg-warning\b|\bbg-warning\//.test(classes)) return "warning";
  return "muted";
}

const join = (...parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(" · ");

const stageBadge = (stage: string): WidgetBadge => {
  const presentation = getApplicationStagePresentation(stage);
  return { label: presentation.label, tone: toneOf(presentation.badge) };
};

/** "Da preparare": one derived state, warning tint, with the board's label */
const TO_PREPARE: WidgetBadge = { label: UNPREPARED_PHASE_LABEL, tone: "warning" };

const askApplication = (candidateName: string, positionTitle: string, id: string) =>
  `Mostrami la candidatura di ${candidateName} per ${positionTitle} (applicationId ${id}).`;

const askSession = (candidateName: string, phaseName: string, id: string) =>
  `Aiutami a prepararmi alla sessione ${phaseName} con ${candidateName} (sessionId ${id}).`;

const askPreparation = (phaseName: string, positionTitle: string, id: string) =>
  `Aiutami a preparare la fase ${phaseName} di ${positionTitle} (positionPhaseId ${id}).`;

// ====================
// ACTION CENTER
// ====================

const EMPTY: Record<ActionCenterQueueKey, string> = {
  triage: "Nessun CV da valutare",
  readyForDecision: "Nessuna fase in attesa",
  withoutSession: "Tutte pianificate",
  phasesToPrepare: "Tutte preparate",
  finalDecisions: "Nessuna",
  waitingForFeedback: "Nessun riscontro in attesa",
  upcomingSessions: "Nessuna pianificata",
  feedbackToWrite: "Tutti inviati",
};

function queueRows(
  key: ActionCenterQueueKey,
  data: ActionCenterForUser["data"],
): WidgetRow[] {
  switch (key) {
    case "triage":
      return data.triage.map((row) => ({
        title: row.candidateName,
        meta: join(row.positionTitle, "Triage"),
        url: links.application(row.applicationId),
        ask: askApplication(row.candidateName, row.positionTitle, row.applicationId),
      }));
    case "readyForDecision":
      return data.readyForDecision.map((row) => ({
        title: row.candidateName,
        meta: join(row.positionTitle, row.phaseName),
        url: links.application(row.applicationId),
        ask: askApplication(row.candidateName, row.positionTitle, row.applicationId),
      }));
    case "withoutSession":
      return data.withoutSession.map((row) => ({
        title: row.candidateName,
        meta: join(row.positionTitle, row.phaseName),
        ...(row.isPrepared ? {} : { badge: TO_PREPARE }),
        url: links.newSession(row.applicationId, row.applicationPhaseId),
        ask: `Aiutami a pianificare la sessione ${row.phaseName} di ${row.candidateName} (applicationPhaseId ${row.applicationPhaseId}).`,
      }));
    case "phasesToPrepare":
      return data.phasesToPrepare.map((row) => ({
        title: row.phaseName,
        meta: row.positionTitle,
        badge: TO_PREPARE,
        url: links.phasePreparation(row.positionId, row.positionPhaseId),
        ask: askPreparation(row.phaseName, row.positionTitle, row.positionPhaseId),
      }));
    case "finalDecisions":
      return data.finalDecisions.map((row) => ({
        title: row.candidateName,
        meta: row.positionTitle,
        url: links.applicationDecision(row.applicationId),
      }));
    case "waitingForFeedback":
      return (data.waitingForFeedback ?? []).map((row) => {
        const missingNames = row.missingInterviewers
          .map((person) => (person.id === row.ownerId ? "tu" : person.name))
          .join(", ");
        return {
          title: row.candidateName,
          meta: join(row.positionTitle, row.phaseName, `Manca: ${missingNames}`),
          url: links.application(row.applicationId),
          ask: askApplication(row.candidateName, row.positionTitle, row.applicationId),
        };
      });
    case "upcomingSessions":
      return data.upcomingSessions.map((row) => {
        const status = SESSION_STATUS_PRESENTATION[row.status];
        return {
          title: row.candidateName,
          meta: join(row.positionTitle, row.phaseName, formatSessionDateTime(row.scheduledAt)),
          badge: { label: status.label, tone: toneOf(status.badge) },
          url: links.session(row.sessionId),
          ask: askSession(row.candidateName, row.phaseName, row.sessionId),
        };
      });
    case "feedbackToWrite":
      return data.feedbackToWrite.map((row) => ({
        title: row.candidateName,
        meta: join(row.positionTitle, row.phaseName, formatSessionDateTime(row.scheduledAt)),
        url: links.sessionFeedback(row.sessionId),
      }));
  }
}

/** "Le mie azioni" of the token user, with the queues of their actor */
export function buildActionCenterWidget(
  result: ActionCenterForUser,
): ActionCenterWidget {
  return {
    kind: "action-center",
    title: "Le mie azioni",
    actorLabel: ACTOR_TYPE_LABEL[result.actor],
    queues: queuesForActor(result.actor, result.data).map((key) => ({
      key,
      title: QUEUE_TITLES[key],
      short: QUEUE_TITLES[key],
      empty: EMPTY[key],
      rows: queueRows(key, result.data),
    })),
    url: links.actionCenter(),
  };
}

/** Plain-text lines of the actor's queues, for clients without widgets */
export function actionCenterText(widget: ActionCenterWidget): string {
  const total = widget.queues.reduce((sum, queue) => sum + queue.rows.length, 0);
  if (total === 0) {
    return `Nessuna azione in attesa (${widget.actorLabel}). Le mie azioni: ${widget.url}`;
  }
  return [
    `Le mie azioni (${widget.actorLabel}):`,
    ...widget.queues
      .filter((queue) => queue.rows.length > 0)
      .flatMap((queue) => [
        `${queue.title}: ${queue.rows.length}`,
        ...queue.rows.map((row) => `- ${join(row.title, row.meta)}: ${row.url}`),
      ]),
  ].join("\n");
}

// ====================
// POSITION
// ====================

export function buildPositionWidget(
  position: Position,
  phases: PositionPhaseRow[],
  applications: ApplicationCard[],
  waitingIds: ReadonlySet<string> = new Set(),
  actorType: ActorType = "owner",
): PositionWidget {
  // An interviewer never sees the stage (outcome) of an application: no
  // badge, no closed count, no per-phase counts
  const interviewer = actorType === "interviewer";
  const open = applications.filter(
    (application) => !CLOSED_STAGES.includes(application.stage),
  );
  const inTriage = open.filter((application) => application.stage === "triage");
  const perPhase = new Map<string, number>();
  for (const application of open) {
    const phaseId = application.currentPhase?.positionPhaseId;
    if (application.stage === "in_phases" && phaseId) {
      perPhase.set(phaseId, (perPhase.get(phaseId) ?? 0) + 1);
    }
  }

  const count = (value: number): WidgetStation["state"] =>
    value > 0 ? "current" : "todo";

  const pipeline: WidgetStation[] = interviewer
    ? phases.map((phase) => ({ label: phase.name, state: "todo" as const }))
    : [
        { label: "Triage", state: count(inTriage.length), count: inTriage.length },
        ...phases.map((phase) => {
          const value = perPhase.get(phase.id) ?? 0;
          return { label: phase.name, state: count(value), count: value };
        }),
      ];

  const status = getPositionStatusPresentation(position.status);
  const toPrepare = phases.filter((phase) => !phase.isPrepared).length;

  return {
    kind: "position",
    title: position.title,
    status: { label: status.label, tone: toneOf(status.badge) },
    facts: [
      { label: "Ingaggio", value: ENGAGEMENT_TYPE_LABEL[position.engagementType] },
      { label: "Livello", value: position.experienceLevel },
      ...(position.contractType
        ? [{ label: "Contratto", value: position.contractType }]
        : []),
      { label: "Candidature", value: String(applications.length) },
      ...(toPrepare > 0
        ? [{ label: "Fasi da preparare", value: String(toPrepare) }]
        : []),
    ],
    skills: position.skills,
    softSkills: position.softSkills,
    pipeline,
    phases: phases.map((phase) => ({
      title: phase.name,
      meta: join(
        PHASE_TYPE_LABEL[phase.type],
        `${phase.checklistCount} voci di checklist`,
        `${phase.questionCount} domande`,
        phase.hasExercise ? "con esercizio" : "senza esercizio",
        phase.interviewerNames.length > 0 && phase.interviewerNames.join(", "),
      ),
      ...(phase.isPrepared ? {} : { badge: TO_PREPARE }),
      url: links.phasePreparation(position.id, phase.id),
      ask: askPreparation(phase.name, position.title, phase.id),
    })),
    closedCount: interviewer ? 0 : applications.length - open.length,
    applications: applications.map((application) => {
      const phaseName = phases.find(
        (phase) => phase.id === application.currentPhase?.positionPhaseId,
      )?.name;
      const waiting = waitingIds.has(application.applicationId);
      if (interviewer) {
        return {
          title: application.candidateName,
          meta: join(waiting && "tocca a te"),
          url: links.application(application.applicationId),
          ask: askApplication(application.candidateName, position.title, application.applicationId),
        };
      }
      return {
        title: application.candidateName,
        meta: join(
          application.stage === "in_phases" && phaseName,
          application.currentPhase &&
            application.stage === "in_phases" &&
            !application.finalPending &&
            phaseProgressLabel(
              application.currentPhase.status,
              application.turn?.action === "riscontro",
            ),
          application.finalPending && "Decisione finale",
          waiting && "tocca a te",
        ),
        badge: stageBadge(application.stage),
        url: links.application(application.applicationId),
        ask: askApplication(application.candidateName, position.title, application.applicationId),
      };
    }),
    url: links.position(position.id),
  };
}

// ====================
// APPLICATION FLOW
// ====================

/**
 * The application line. An interviewer sees the path and their own sessions
 * only: no phase status (an outcome of a previous phase is never theirs).
 */
export function buildApplicationFlowWidget(
  detail: ApplicationDetail,
  actorType: ActorType,
  userId: string,
): ApplicationFlowWidget {
  const interviewer = actorType === "interviewer";
  const closed = !interviewer && CLOSED_STAGES.includes(detail.stage);
  const candidateName = fullName(detail.candidate);
  const currentIndex = detail.phases.findIndex(
    (phase) => phase.status !== "advanced",
  );

  const track: WidgetStation[] = closed
    ? []
    : [
        ...detail.phases.map((phase, index) => ({
          label: phase.name,
          state:
            interviewer
              ? index === detail.phases.length - 1
                ? ("current" as const)
                : ("done" as const)
              : phase.status === "advanced"
                ? ("done" as const)
                : index === currentIndex
                  ? ("current" as const)
                  : ("todo" as const),
        })),
        ...detail.futurePhases.map((phase) => ({
          label: phase.name,
          state: "todo" as const,
        })),
      ];

  const sessions: WidgetRow[] = detail.phases.flatMap((phase) =>
    phase.sessions
      .filter(
        (session) =>
          !interviewer ||
          session.interviewers.some((person) => person.userId === userId),
      )
      .map((session) => {
        const status = SESSION_STATUS_PRESENTATION[session.status];
        return {
          title: join(phase.name, formatSessionDateTime(session.scheduledAt)),
          meta: session.interviewers.map((person) => person.name).join(", "),
          badge: { label: status.label, tone: toneOf(status.badge) },
          url: links.session(session.id),
          ask: askSession(candidateName, phase.name, session.id),
        };
      }),
  );

  return {
    kind: "application-flow",
    candidateName,
    positionTitle: detail.position.title,
    doNotContact: detail.candidate.doNotContact,
    // Stage (outcome) of the application: owner and administrator only
    ...(interviewer
      ? {}
      : {
          stage: stageBadge(detail.stage),
          stageSince: formatSessionDateTime(detail.stageChangedAt),
        }),
    owner: detail.position.ownerName,
    track,
    decisionUrl:
      !interviewer && detail.decision ? links.applicationDecision(detail.id) : null,
    sessions,
    url: links.application(detail.id),
  };
}
