/**
 * Read tools (scope recruit:read). They read the data layer only.
 * Compile-level adaptation: the full MCP redesign belongs to step 8.
 */

import {
  getActionCenterForUser,
  getApplicationDetail,
  getApplicationsByPosition,
} from "@/lib/data/applications";
import { getPositionById, getPositions } from "@/lib/data/positions";
import { getAgendaSessions, getSessionPreparation } from "@/lib/data/sessions";
import {
  actionCenterInputSchema,
  getApplicationInputSchema,
  getInterviewInputSchema,
  getPositionInputSchema,
  listInterviewsInputSchema,
  listPositionsInputSchema,
} from "@/lib/schemas";
import { UserError } from "@/lib/services/user-error";
import { defineTool } from "./types";

const POSITIONS_PAGE_SIZE = 20;

export const actionCenterTool = defineTool({
  name: "action_center",
  title: "Le mie azioni",
  description:
    "Il lavoro che aspetta l'utente: CV da valutare, fasi pronte per avanti/stop, sessioni in arrivo e riscontri da scrivere.",
  scope: "recruit:read",
  group: "read",
  inputSchema: actionCenterInputSchema,
  widget: "action-center",
  readOnly: true,
  async handler(actor) {
    const result = await getActionCenterForUser(
      { id: actor.userId, actor: "owner" },
      { now: new Date() },
    );

    return {
      text: `Azioni: ${result.data.triage.length} CV da valutare, ${result.data.readyForDecision.length} fasi pronte, ${result.data.upcomingSessions.length} sessioni in arrivo.`,
      structured: { data: result.data, actor: result.actor },
      auditSummary: `triage=${result.data.triage.length} ready=${result.data.readyForDecision.length} sessions=${result.data.upcomingSessions.length}`,
    };
  },
});

export const listPositionsTool = defineTool({
  name: "list_positions",
  title: "Elenco posizioni",
  description:
    "Le posizioni, filtrabili per titolo e stato (draft, open, closed, all), 20 per pagina.",
  scope: "recruit:read",
  group: "read",
  inputSchema: listPositionsInputSchema,
  readOnly: true,
  async handler(_actor, input) {
    const page = await getPositions({
      search: input.search,
      status: input.status,
      page: input.page,
      pageSize: POSITIONS_PAGE_SIZE,
    });
    return {
      text: page.positions
        .map((position) => `${position.title} (${position.status})`)
        .join("\n"),
      structured: {
        positions: page.positions.map((position) => ({
          id: position.id,
          title: position.title,
          status: position.status,
          experienceLevel: position.experienceLevel,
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
  description: "Una posizione e le candidature sul tabellone.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getPositionInputSchema,
  widget: "position",
  readOnly: true,
  async handler(_actor, input) {
    const position = await getPositionById(input.positionId);
    if (!position) throw new UserError("Posizione non trovata");

    const applications = await getApplicationsByPosition(position.id);

    return {
      text: `${position.title}: ${applications.length} candidature.`,
      structured: {
        position: {
          id: position.id,
          title: position.title,
          status: position.status,
          experienceLevel: position.experienceLevel,
          skills: position.skills,
          softSkills: position.softSkills,
          contractType: position.contractType,
          description: position.description,
        },
        applications,
      },
      auditSummary: `position=${position.id} applications=${applications.length}`,
    };
  },
});

export const getApplicationTool = defineTool({
  name: "get_application",
  title: "Dettaglio candidatura",
  description:
    "Una candidatura: candidato, posizione, fasi, sessioni e decisione. Il CV completo solo con includeCv: true.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getApplicationInputSchema,
  widget: "application-flow",
  readOnly: true,
  async handler(_actor, input) {
    const detail = await getApplicationDetail(input.applicationId);
    if (!detail) throw new UserError("Candidatura non trovata");

    return {
      text: `${detail.candidate.firstName} ${detail.candidate.lastName} · ${detail.position.title} · ${detail.stage}`,
      structured: { application: detail },
      auditSummary: `application=${detail.id}`,
    };
  },
});

export const listInterviewsTool = defineTool({
  name: "list_interviews",
  title: "Elenco sessioni",
  description:
    "Le sessioni pianificate e in corso, filtrabili per data; con mineOnly solo quelle in cui l'utente partecipa.",
  scope: "recruit:read",
  group: "read",
  inputSchema: listInterviewsInputSchema,
  readOnly: true,
  async handler(actor, input) {
    const rows = await getAgendaSessions();
    const from = input.from ? new Date(input.from) : undefined;
    const to = input.to ? new Date(input.to) : undefined;

    const filtered = rows.filter((row) => {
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
      text: filtered
        .map(
          (row) =>
            `${row.candidateName} · ${row.positionTitle} · ${row.phaseName}`,
        )
        .join("\n"),
      structured: { sessions: filtered },
      auditSummary: `count=${filtered.length}`,
    };
  },
});

export const getInterviewTool = defineTool({
  name: "get_interview",
  title: "Preparazione sessione",
  description:
    "La preparazione di una sessione: quando, intervistatori, checklist, domande della fase, domande personalizzate e test.",
  scope: "recruit:read",
  group: "read",
  inputSchema: getInterviewInputSchema,
  readOnly: true,
  async handler(_actor, input) {
    const session = await getSessionPreparation(input.interviewId);
    if (!session) throw new UserError("Sessione non trovata");

    return {
      text: `${session.candidate.firstName} ${session.candidate.lastName} · ${session.phase.name}`,
      structured: { session },
      auditSummary: `session=${session.id}`,
    };
  },
});

export const readTools = [
  actionCenterTool,
  listPositionsTool,
  getPositionTool,
  getApplicationTool,
  listInterviewsTool,
  getInterviewTool,
];
