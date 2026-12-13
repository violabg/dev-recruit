import {
  getActionCenterForUser,
  getApplicationFor,
  getApplicationsByPosition,
} from "@/lib/data/applications";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById, getPositions } from "@/lib/data/positions";
import {
  getAgendaSessions,
  getSessionPreparationFor,
} from "@/lib/data/sessions";
import { tool } from "ai";
import { z } from "zod";
import type { CurrentUser } from "@/lib/auth-server";
import { baseSchemas } from "@/lib/schemas/base";
import { routes } from "@/lib/routes";
import { UserError } from "@/lib/services/user-error";
import { viewerOf } from "@/lib/services/visibility";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { actionCenterSummary } from "./action-center";
import { loadCandidateCvText } from "./cv";
import { buildApplicationView, buildSessionView } from "./views";

const actionCenterInputSchema = z.object({});

const listPositionsInputSchema = z.object({
  search: z.string().max(100, "Ricerca di al massimo 100 caratteri").optional(),
  status: z.enum(["draft", "open", "closed", "all"]).default("all"),
  mineOnly: z
    .boolean()
    .optional()
    .describe("true: solo le posizioni di cui l'utente è responsabile."),
  page: z.number().int().min(1, "La pagina parte da 1").default(1),
});

const getPositionInputSchema = z.object({
  positionId: baseSchemas.id,
});

const getApplicationInputSchema = z.object({
  applicationId: baseSchemas.id,
  includeCv: z
    .boolean()
    .default(false)
    .describe("true solo se l'utente chiede esplicitamente il testo del CV."),
});

const listSessionsInputSchema = z.object({
  applicationId: baseSchemas.id.optional(),
  mineOnly: z
    .boolean()
    .default(false)
    .describe("true: solo le sessioni in cui l'utente è intervistatore."),
  from: z.iso
    .datetime({ offset: true, message: "Data di inizio non valida" })
    .optional(),
  to: z.iso
    .datetime({ offset: true, message: "Data di fine non valida" })
    .optional(),
});

const getSessionInputSchema = z.object({
  sessionId: baseSchemas.id,
  includeCv: z
    .boolean()
    .default(false)
    .describe(
      "true per leggere il testo del CV, per esempio per proporre le domande personalizzate.",
    ),
});

const POSITIONS_PAGE_SIZE = 20;

const lines = (...parts: (string | false | null | undefined)[]) =>
  parts
    .filter((part) => part !== false && part !== null && part !== undefined)
    .join("\n");

// Bound lists and long descriptions before adding results to the model context.
function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.slice(0, 12).map(compact);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        key === "description" && typeof item === "string"
          ? truncate(item, 500)
          : compact(item),
      ]),
    );
  }
  return value;
}

function truncate(text: string, limit: number) {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

type Reader = Pick<CurrentUser, "id" | "actor">;

function readTool<Input>(definition: {
  description: string;
  inputSchema: z.ZodType<Input>;
  handler: (
    user: Reader,
    input: Input,
  ) => Promise<{ summary: string; data?: unknown; queues?: unknown }>;
}) {
  return (user: Reader) =>
    tool({
      description: definition.description,
      inputSchema: definition.inputSchema,
      execute: async (input) => {
        try {
          const result = await definition.handler(user, input);
          if (!result.data) return result;
          return {
            summary: truncate(result.summary, 800),
            data: compact(result.data),
          };
        } catch (error) {
          return {
            error:
              error instanceof UserError
                ? error.message
                : "Impossibile leggere i dati richiesti.",
          };
        }
      },
    });
}

const readers = {
  action_center: readTool({
    description:
      "Il lavoro che aspetta l'utente, con le code del suo attore. Responsabile: CV da valutare, fasi pronte per avanti/stop, candidati senza sessione, fasi da preparare, decisioni finali e candidature in attesa di riscontri. Intervistatore: fasi da preparare, riscontri da scrivere, sessioni in arrivo.",
    inputSchema: actionCenterInputSchema,
    async handler(user) {
      return actionCenterSummary(await getActionCenterForUser(user));
    },
  }),

  list_positions: readTool({
    description:
      "Le posizioni con responsabile e numero di candidature, filtrabili per titolo, stato (draft, open, closed, all) e solo le proprie (mineOnly), 20 per pagina.",
    inputSchema: listPositionsInputSchema,
    async handler(user, input) {
      const page = await getPositions({
        search: input.search,
        status: input.status,
        ...(input.mineOnly ? { ownerId: user.id } : {}),
        page: input.page,
        pageSize: POSITIONS_PAGE_SIZE,
      });
      return {
        summary: page.positions
          .map((position) => {
            const ownerPart = position.owner?.name
              ? `, responsabile: ${position.owner.name}`
              : "";
            return `${position.title} (${position.status}, ${position.applicationsCount ?? 0} candidati${ownerPart})`;
          })
          .join("\n"),
        data: {
          positions: page.positions.map((position) => ({
            id: position.id,
            title: position.title,
            status: position.status,
            experienceLevel: position.experienceLevel,
            ownerName: position.owner?.name ?? null,
            isMine: position.owner?.id === user.id,
            applicationsCount: position.applicationsCount ?? 0,
            path: routes.position(position.id),
          })),
          totalCount: page.totalCount,
          currentPage: page.currentPage,
          totalPages: page.totalPages,
        },
      };
    },
  }),

  get_position: readTool({
    description:
      "Una posizione: descrizione, tipo di ingaggio, fasi del percorso con la loro preparazione (positionPhaseId, da preparare o pronta, esercizio) e candidature per fase.",
    inputSchema: getPositionInputSchema,
    async handler(user, input) {
      const position = await getPositionById(input.positionId);
      if (!position) throw new UserError("Posizione non trovata");

      const [phases, applications] = await Promise.all([
        getPositionPhases(position.id),
        user.actor === "interviewer"
          ? []
          : getApplicationsByPosition(position.id),
      ]);

      return {
        summary: lines(
          user.actor === "interviewer"
            ? position.title
            : `${position.title}: ${applications.length} candidature.`,
          "Percorso:",
          ...phases.map(
            (phase) =>
              `- ${phase.name} (positionPhaseId ${phase.id}): ${phase.isPrepared ? "pronta" : "da preparare"}${phase.hasExercise ? ", con esercizio" : ""}`,
          ),
          `Apri in dev-recruit: ${routes.position(position.id)}`,
        ),
        data: {
          position: {
            id: position.id,
            path: routes.position(position.id),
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
            stage: application.stage,
            currentPhase: application.currentPhase,
            finalPending: application.finalPending,
          })),
        },
      };
    },
  }),

  get_application: readTool({
    description:
      "Una candidatura: candidato, posizione, fasi (applicationPhaseId) e sessioni. Al responsabile anche i riscontri inviati; a un intervistatore solo le sue sessioni. Mai la decisione finale né punteggi. Il testo del CV solo con includeCv: true.",
    inputSchema: getApplicationInputSchema,
    async handler(user, input) {
      const detail = await getApplicationFor(
        input.applicationId,
        viewerOf(user),
      );
      if (!detail) throw new UserError("Candidatura non trovata");

      const cvText = input.includeCv
        ? await loadCandidateCvText(detail.candidate.id)
        : undefined;
      const application = buildApplicationView(detail, cvText);

      return {
        summary: lines(
          [
            application.candidate.name,
            application.position.title,
            "stage" in application ? application.stage : null,
          ]
            .filter(Boolean)
            .join(" · "),
          `Apri in dev-recruit: ${application.path}`,
        ),
        data: { application },
      };
    },
  }),

  list_sessions: readTool({
    description:
      "Le sessioni pianificate e in corso, filtrabili per candidatura e per data; con mineOnly solo quelle in cui l'utente è intervistatore.",
    inputSchema: listSessionsInputSchema,
    async handler(user, input) {
      const rows = await getAgendaSessions();
      const from = input.from ? new Date(input.from) : undefined;
      const to = input.to ? new Date(input.to) : undefined;

      const filtered = rows.filter((row) => {
        if (input.applicationId && row.applicationId !== input.applicationId)
          return false;
        if (from && row.scheduledAt < from) return false;
        if (to && row.scheduledAt > to) return false;
        if (input.mineOnly || user.actor === "interviewer") {
          return row.interviewers.some(
            (interviewer) => interviewer.userId === user.id,
          );
        }
        return true;
      });

      return {
        summary: filtered.length
          ? filtered
              .map(
                (row) =>
                  `${row.candidateName} · ${row.positionTitle} · ${row.phaseName} · ${formatSessionDateTime(row.scheduledAt)} (sessionId ${row.sessionId})`,
              )
              .join("\n")
          : "Nessuna sessione pianificata o in corso.",
        data: {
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
            interviewers: row.interviewers.map(
              (interviewer) => interviewer.name,
            ),
            path: routes.session(row.sessionId),
          })),
        },
      };
    },
  }),

  get_session: readTool({
    description:
      "La preparazione di una sessione, come la vede l'intervistatore: quando, intervistatori, checklist e domande della fase, domande personalizzate, esercizio, link della riunione. Mai i riscontri delle fasi precedenti né le decisioni. Il testo del CV solo con includeCv: true.",
    inputSchema: getSessionInputSchema,
    async handler(user, input) {
      const session = await getSessionPreparationFor(
        input.sessionId,
        viewerOf(user),
      );
      if (!session) throw new UserError("Sessione non trovata");

      const cvText = input.includeCv
        ? await loadCandidateCvText(session.candidate.id)
        : undefined;
      const view = buildSessionView(session, cvText);

      return {
        summary: lines(
          `${view.candidateName} · ${view.phase.name} · ${view.scheduledAt} (${view.status})`,
          `Checklist: ${view.checklist.length} · domande della fase: ${view.phaseQuestions.length} · domande personalizzate: ${view.personalizedQuestions.length}${view.exercise ? ` · esercizio: ${view.exercise.title}` : ""}`,
          `Apri in dev-recruit: ${view.path}`,
        ),
        data: { session: view },
      };
    },
  }),
};

export const DB_READ_TOOL_NAMES = new Set(Object.keys(readers));

export function buildAssistantDbTools({ id, actor }: Reader) {
  return Object.fromEntries(
    Object.entries(readers).map(([name, build]) => [
      name,
      build({ id, actor }),
    ]),
  );
}
