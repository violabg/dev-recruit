/**
 * Read tools (scope recruit:read). They read the data layer only and answer
 * as the token user's own actor: an interviewer receives their own queues and
 * only the material the independence rule lets them see.
 */

import {
  getActionCenterForUser,
  getApplicationDetail,
  getApplicationsByPosition,
  waitingApplicationIds,
} from "@/lib/data/applications";
import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById, getPositions } from "@/lib/data/positions";
import {
  getAgendaSessions,
  getSchedulingData,
  getSessionPreparation,
} from "@/lib/data/sessions";
import {
  actionCenterInputSchema,
  getApplicationInputSchema,
  getPhasePreparationInputSchema,
  getPositionInputSchema,
  getSchedulingOptionsInputSchema,
  getSessionInputSchema,
  listPositionsInputSchema,
  listSessionsInputSchema,
} from "@/lib/schemas";
import { UserError } from "@/lib/services/user-error";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { links } from "../links";
import { loadCandidateCvText } from "../untrusted";
import {
  buildApplicationView,
  buildPhasePreparationView,
  buildSchedulingView,
  buildSessionView,
} from "../views";
import {
  actionCenterText,
  buildActionCenterWidget,
  buildApplicationFlowWidget,
  buildPositionWidget,
} from "../widgets/build";
import { defineTool } from "./types";

const POSITIONS_PAGE_SIZE = 20;

const lines = (...parts: (string | false | null | undefined)[]) =>
  parts.filter((part) => part !== false && part !== null && part !== undefined).join("\n");

export const actionCenterTool = defineTool({
  name: "action_center",
  title: "Le mie azioni",
  description:
    "Il lavoro che aspetta l'utente, con le code del suo attore. Responsabile: CV da valutare, fasi pronte per avanti/stop, candidati senza sessione, fasi da preparare, decisioni finali e candidature in attesa di riscontri. Intervistatore: fasi da preparare, riscontri da scrivere, sessioni in arrivo.",
  scope: "recruit:read",
  group: "read",
  inputSchema: actionCenterInputSchema,
  widget: "action-center",
  readOnly: true,
  async handler(actor) {
    const result = await getActionCenterForUser(
      { id: actor.userId, actor: actor.actorType },
      { now: new Date() },
    );
    const widget = buildActionCenterWidget(result);
    const counts = widget.queues.map((queue) => `${queue.key}=${queue.rows.length}`);

    return {
      text: actionCenterText(widget),
      structured: { actor: result.actor, widget },
      auditSummary: `actor=${result.actor} ${counts.join(" ")}`,
    };
  },
});

export const listPositionsTool = defineTool({
  name: "list_positions",
  title: "Elenco posizioni",
  description:
    "Le posizioni con responsabile e numero di candidature, filtrabili per titolo, stato (draft, open, closed, all) e solo le proprie (mineOnly), 20 per pagina.",
  scope: "recruit:read",
  group: "read",
  inputSchema: listPositionsInputSchema,
  readOnly: true,
  async handler(actor, input) {
    const page = await getPositions({
      search: input.search,
      status: input.status,
      ...(input.mineOnly ? { ownerId: actor.userId } : {}),
      page: input.page,
      pageSize: POSITIONS_PAGE_SIZE,
    });
    return {
      text: page.positions
        .map((position) => {
          const ownerPart = position.owner?.name
            ? `, responsabile: ${position.owner.name}`
            : "";
          return `${position.title} (${position.status}, ${position.applicationsCount ?? 0} candidati${ownerPart})`;
        })
        .join("\n"),
      structured: {
        positions: page.positions.map((position) => ({
          id: position.id,
          title: position.title,
          status: position.status,
          experienceLevel: position.experienceLevel,
          ownerName: position.owner?.name ?? null,
          isMine: position.owner?.id === actor.userId,
          applicationsCount: position.applicationsCount ?? 0,
          url: links.position(position.id),
        })),
        totalCount: page.totalCount,
        currentPage: page.currentPage,
        totalPages: page.totalPages,
      },
      auditSummary: `count=${page.positions.length} total=${page.totalCount} page=${page.currentPage}`,
    };
  },
});

export const getPositionTool = defineTool({
  name: "get_position",
  title: "Dettaglio posizione",
  description:
    "Una posizione: descrizione, tipo di ingaggio, fasi del percorso con la loro preparazione (positionPhaseId, da preparare o pronta, esercizio) e candidature per fase.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getPositionInputSchema,
  widget: "position",
  readOnly: true,
  async handler(actor, input) {
    const position = await getPositionById(input.positionId);
    if (!position) throw new UserError("Posizione non trovata");

    const [phases, applications, actions] = await Promise.all([
      getPositionPhases(position.id),
      actor.actorType === "interviewer" ? [] : getApplicationsByPosition(position.id),
      getActionCenterForUser(
        { id: actor.userId, actor: actor.actorType },
        { now: new Date() },
      ),
    ]);
    const widget = buildPositionWidget(
      position,
      phases,
      applications,
      waitingApplicationIds(actions),
      actor.actorType,
    );

    return {
      text: lines(
        actor.actorType === "interviewer" ? position.title : `${position.title}: ${applications.length} candidature.`,
        "Percorso:",
        ...phases.map(
          (phase) =>
            `- ${phase.name} (positionPhaseId ${phase.id}): ${phase.isPrepared ? "pronta" : "da preparare"}${phase.hasExercise ? ", con esercizio" : ""}`,
        ),
        `Apri in dev-recruit: ${widget.url}`,
      ),
      structured: {
        position: {
          id: position.id,
          title: position.title,
          status: position.status,
          engagementType: position.engagementType,
          experienceLevel: position.experienceLevel,
          skills: position.skills,
          softSkills: position.softSkills,
          contractType: position.contractType,
          description: position.description,
        },
        phases: phases.map((phase) => ({
          positionPhaseId: phase.id,
          name: phase.name,
          type: phase.type,
          order: phase.order,
          prepared: phase.isPrepared,
          checklistCount: phase.checklistCount,
          questionCount: phase.questionCount,
          interviewers: phase.interviewerNames,
          hasExercise: phase.hasExercise,
        })),
        applications: applications.map((application) => ({
          applicationId: application.applicationId,
          candidateName: application.candidateName,
          doNotContact: application.doNotContact,
          // Stage, phase status and pending final decision: owner and admin only
          ...(actor.actorType === "interviewer"
            ? {}
            : {
                stage: application.stage,
                currentPhase: application.currentPhase,
                finalPending: application.finalPending,
              }),
        })),
        widget,
      },
      auditSummary: `position=${position.id} phases=${phases.length} applications=${applications.length}`,
    };
  },
});

export const getApplicationTool = defineTool({
  name: "get_application",
  title: "Dettaglio candidatura",
  description:
    "Una candidatura: candidato, posizione, fasi (applicationPhaseId) e sessioni. Al responsabile anche i riscontri inviati; a un intervistatore solo il percorso e le sue sessioni. Mai la decisione finale né punteggi. Il testo del CV solo con includeCv: true.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getApplicationInputSchema,
  widget: "application-flow",
  readOnly: true,
  async handler(actor, input) {
    const detail = await getApplicationDetail(input.applicationId);
    if (!detail || (actor.actorType === "interviewer" && !detail.phases.some(
      phase => phase.sessions.some(session => session.interviewers.some(person => person.userId === actor.userId))
    ))) throw new UserError("Candidatura non trovata");

    const cvText = input.includeCv
      ? await loadCandidateCvText(detail.candidate.id)
      : undefined;
    const application = buildApplicationView(
      detail,
      actor.actorType,
      actor.userId,
      cvText,
    );

    return {
      text: lines(
        [
          application.candidate.name,
          application.position.title,
          "stage" in application ? application.stage : null,
        ]
          .filter(Boolean)
          .join(" · "),
        `Apri in dev-recruit: ${application.url}`,
      ),
      structured: {
        application,
        widget: buildApplicationFlowWidget(detail, actor.actorType, actor.userId),
      },
      auditSummary: `application=${detail.id} actor=${actor.actorType} cv=${input.includeCv}`,
    };
  },
});

export const listSessionsTool = defineTool({
  name: "list_sessions",
  title: "Elenco sessioni",
  description:
    "Le sessioni pianificate e in corso, filtrabili per candidatura e per data; con mineOnly solo quelle in cui l'utente è intervistatore.",
  scope: "recruit:read",
  group: "read",
  inputSchema: listSessionsInputSchema,
  readOnly: true,
  async handler(actor, input) {
    const rows = await getAgendaSessions();
    const from = input.from ? new Date(input.from) : undefined;
    const to = input.to ? new Date(input.to) : undefined;

    const filtered = rows.filter((row) => {
      if (input.applicationId && row.applicationId !== input.applicationId) return false;
      if (from && row.scheduledAt < from) return false;
      if (to && row.scheduledAt > to) return false;
      if (input.mineOnly) {
        return row.interviewers.some(
          (interviewer) => interviewer.userId === actor.userId,
        );
      }
      return true;
    });

    return {
      text: filtered.length
        ? filtered
            .map(
              (row) =>
                `${row.candidateName} · ${row.positionTitle} · ${row.phaseName} · ${formatSessionDateTime(row.scheduledAt)} (sessionId ${row.sessionId})`,
            )
            .join("\n")
        : "Nessuna sessione pianificata o in corso.",
      structured: {
        sessions: filtered.map((row) => ({
          sessionId: row.sessionId,
          applicationId: row.applicationId,
          scheduledAt: row.scheduledAt,
          durationMinutes: row.durationMinutes,
          status: row.status,
          meetingUrl: row.meetingUrl,
          candidateName: row.candidateName,
          positionTitle: row.positionTitle,
          phaseName: row.phaseName,
          interviewers: row.interviewers.map((interviewer) => interviewer.name),
          url: links.session(row.sessionId),
        })),
      },
      auditSummary: `count=${filtered.length}`,
    };
  },
});

export const getSessionTool = defineTool({
  name: "get_session",
  title: "Preparazione della sessione",
  description:
    "La preparazione di una sessione, come la vede l'intervistatore: quando, intervistatori, checklist e domande della fase, domande personalizzate, esercizio, link della riunione. Mai i riscontri delle fasi precedenti né le decisioni. Il testo del CV solo con includeCv: true.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getSessionInputSchema,
  readOnly: true,
  async handler(actor, input) {
    const session = await getSessionPreparation(input.sessionId);
    if (!session || (actor.actorType === "interviewer" &&
      !session.interviewers.some(person => person.userId === actor.userId))) throw new UserError("Sessione non trovata");

    const cvText = input.includeCv
      ? await loadCandidateCvText(session.candidate.id)
      : undefined;
    const view = buildSessionView(session, cvText);

    return {
      text: lines(
        `${view.candidateName} · ${view.phase.name} · ${view.scheduledAt} (${view.status})`,
        `Checklist: ${view.checklist.length} · domande della fase: ${view.phaseQuestions.length} · domande personalizzate: ${view.personalizedQuestions.length}${view.exercise ? ` · esercizio: ${view.exercise.title}` : ""}`,
        `Apri in dev-recruit: ${view.url}`,
      ),
      structured: { session: view },
      auditSummary: `session=${session.id} cv=${input.includeCv}`,
    };
  },
});

export const getPhasePreparationTool = defineTool({
  name: "get_phase_preparation",
  title: "Preparazione della fase",
  description:
    "La preparazione di una fase della posizione, condivisa da tutti i candidati: checklist, domande, intervistatori predefiniti, esercizio e la versione da usare per modificarla. Pronta con almeno una voce di checklist e un intervistatore predefinito.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getPhasePreparationInputSchema,
  readOnly: true,
  async handler(_actor, input) {
    const row = await getPhasePreparation(input.positionPhaseId);
    if (!row) throw new UserError("Fase non trovata");
    const view = buildPhasePreparationView(row);

    return {
      text: lines(
        `${view.phaseName} (${view.phaseType}): ${view.prepared ? "pronta" : "da preparare"}.`,
        `Checklist: ${view.checklist.length} · domande: ${view.questions.length} · intervistatori: ${view.interviewers.map((person) => person.name).join(", ") || "nessuno"}${view.exercise ? ` · esercizio: ${view.exercise.title}` : ""}`,
        `Apri in dev-recruit: ${view.url}`,
      ),
      structured: { preparation: view },
      auditSummary: `phase=${view.positionPhaseId} prepared=${view.prepared}`,
    };
  },
});

export const getSchedulingOptionsTool = defineTool({
  name: "get_scheduling_options",
  title: "Opzioni di pianificazione",
  description:
    "Per pianificare la sessione di una fase della candidatura: intervistatori predefiniti della fase, intervistatori disponibili, se la fase è preparata e se ha già una sessione attiva.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getSchedulingOptionsInputSchema,
  readOnly: true,
  async handler(_actor, input) {
    const data = await getSchedulingData(input.applicationPhaseId);
    if (!data) throw new UserError("Fase della candidatura non trovata");
    const view = buildSchedulingView(data);

    return {
      text: lines(
        `${view.candidateName} · ${view.positionTitle} · ${view.phaseName}`,
        view.activeSessionUrl && `La fase ha già una sessione attiva: ${view.activeSessionUrl}`,
        !view.prepared && `La fase non è ancora preparata: ${view.preparationUrl}`,
        `Intervistatori predefiniti: ${view.defaultInterviewers.map((person) => person.name).join(", ") || "nessuno"}`,
        `Pianifica dalla dashboard: ${view.url}`,
      ),
      structured: { scheduling: view },
      auditSummary: `application_phase=${view.applicationPhaseId} active=${Boolean(view.activeSessionUrl)}`,
    };
  },
});

export const readTools = [
  actionCenterTool,
  listPositionsTool,
  getPositionTool,
  getApplicationTool,
  listSessionsTool,
  getSessionTool,
  getPhasePreparationTool,
  getSchedulingOptionsTool,
];
