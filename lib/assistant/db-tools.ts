import {
  getActionCenterForUser,
  getApplicationFor,
  getApplicationsByPosition,
} from "@/lib/data/applications";
import { getCandidatePickerOptions } from "@/lib/data/candidates";
import { getPathTemplates } from "@/lib/data/path-templates";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById, getPositions } from "@/lib/data/positions";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import {
  getAgendaSessions,
  getSessionPreparationFor,
} from "@/lib/data/sessions";
import { getSelectableUsers } from "@/lib/data/users";
import { tool } from "ai";
import { z } from "zod";
import type { CurrentUser } from "@/lib/auth-server";
import { getApplicationStagePresentation } from "@/lib/presentation/application-stage";
import { fullName } from "@/lib/presentation/person";
import { PHASE_TYPE_LABEL } from "@/lib/presentation/phase";
import { ACTOR_TYPE_LABEL } from "@/lib/presentation/user";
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

const searchCandidatesInputSchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, "Ricerca di al massimo 100 caratteri")
    .optional()
    .describe("Nome, cognome o parte del nome del candidato da cercare."),
});

const listUsersInputSchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, "Ricerca di al massimo 100 caratteri")
    .optional()
    .describe("Nome o parte del nome della persona da cercare."),
  actor: z
    .enum(["owner", "interviewer", "admin", "all"])
    .default("all")
    .describe(
      "Filtra per ruolo: owner (Responsabile), interviewer (Intervistatore), admin o all.",
    ),
});

const listPathTemplatesInputSchema = z.object({});

const listReferenceDataInputSchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, "Ricerca di al massimo 100 caratteri")
    .optional()
    .describe("Filtra competenze e soft skill per parola chiave."),
});

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesAllTokens(haystack: string, query?: string): boolean {
  if (!query) return true;
  const tokens = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const normalized = normalizeSearch(haystack);
  return tokens.every((token) => normalized.includes(token));
}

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

  search_candidates: readTool({
    description:
      "Cerca candidati nel bacino per nome o cognome (solo Responsabile e Amministratore). Restituisce ID, nome, eventuale avviso 'Non ricontattare' e candidature attuali.",
    inputSchema: searchCandidatesInputSchema,
    async handler(user, input) {
      if (user.actor === "interviewer") {
        throw new UserError("Accesso non disponibile");
      }
      const all = await getCandidatePickerOptions();
      const matched = all.filter((candidate) =>
        matchesAllTokens(fullName(candidate), input.search),
      );
      const shown = matched.slice(0, 12);

      return {
        summary: shown.length
          ? shown
              .map((candidate) => {
                const name = fullName(candidate);
                const flag = candidate.doNotContact ? " [Non ricontattare]" : "";
                const apps = candidate.applications.length
                  ? ` (${candidate.applications.map((a) => `${a.positionTitle}: ${getApplicationStagePresentation(a.stage).label}`).join(", ")})`
                  : " (nessuna candidatura)";
                return `${name}${flag}${apps} — candidateId ${candidate.id}`;
              })
              .join("\n")
          : "Nessun candidato trovato.",
        data: {
          totalCount: matched.length,
          candidates: shown.map((candidate) => ({
            candidateId: candidate.id,
            name: fullName(candidate),
            doNotContact: candidate.doNotContact,
            path: routes.candidate(candidate.id),
            applications: candidate.applications.map((application) => ({
              positionId: application.positionId,
              positionTitle: application.positionTitle,
              stage: getApplicationStagePresentation(application.stage).label,
            })),
          })),
        },
      };
    },
  }),

  list_users: readTool({
    description:
      "Elenca utenti attivi (non bloccati) filtrabili per nome e ruolo (owner, interviewer, admin, all), utile per trovare l'ID di intervistatori o responsabili.",
    inputSchema: listUsersInputSchema,
    async handler(_user, input) {
      const all = await getSelectableUsers();
      const filtered = all.filter((person) => {
        if (input.actor !== "all" && person.actor !== input.actor) {
          return false;
        }
        return matchesAllTokens(person.name, input.search);
      });
      const shown = filtered.slice(0, 12);

      return {
        summary: shown.length
          ? shown
              .map(
                (person) =>
                  `${person.name} (${ACTOR_TYPE_LABEL[person.actor] ?? person.actor}) — userId ${person.id}`,
              )
              .join("\n")
          : "Nessun utente trovato.",
        data: {
          totalCount: filtered.length,
          users: shown.map((person) => ({
            userId: person.id,
            name: person.name,
            actor: person.actor,
            actorLabel: ACTOR_TYPE_LABEL[person.actor] ?? person.actor,
          })),
        },
      };
    },
  }),

  list_path_templates: readTool({
    description:
      "Elenca i modelli di percorso disponibili con le loro fasi ordinate, per scegliere pathTemplateId quando si crea una posizione.",
    inputSchema: listPathTemplatesInputSchema,
    async handler() {
      const templates = await getPathTemplates();
      return {
        summary: templates.length
          ? templates
              .map(
                (tpl) =>
                  `${tpl.name} (pathTemplateId ${tpl.id}): ${tpl.phases.map((p) => `${p.name} [${PHASE_TYPE_LABEL[p.type]}]`).join(" → ")}`,
              )
              .join("\n")
          : "Nessun modello di percorso disponibile.",
        data: {
          templates: templates.map((tpl) => ({
            pathTemplateId: tpl.id,
            name: tpl.name,
            description: tpl.description,
            phases: tpl.phases.map((phase) => ({
              name: phase.name,
              type: phase.type,
              typeLabel: PHASE_TYPE_LABEL[phase.type],
              order: phase.order,
            })),
          })),
        },
      };
    },
  }),

  list_reference_data: readTool({
    description:
      "Elenca livelli di esperienza, tipi di contratto e competenze tecniche/soft skill configurate per compilare i dettagli di una posizione.",
    inputSchema: listReferenceDataInputSchema,
    async handler(_user, input) {
      const options = await getPositionFieldOptions();
      const skills = options.allSkills
        .map((item) => item.label)
        .filter((label) => matchesAllTokens(label, input.search));
      const softSkills = options.allSoftSkills
        .map((item) => item.label)
        .filter((label) => matchesAllTokens(label, input.search));

      return {
        summary: lines(
          options.experienceLevels.length
            ? `Livelli: ${options.experienceLevels.join(", ")}`
            : null,
          options.contractTypes.length
            ? `Contratti: ${options.contractTypes.join(", ")}`
            : null,
          skills.length ? `Competenze: ${skills.slice(0, 12).join(", ")}` : null,
          softSkills.length
            ? `Soft skill: ${softSkills.slice(0, 12).join(", ")}`
            : null,
        ),
        data: {
          experienceLevels: options.experienceLevels,
          contractTypes: options.contractTypes,
          skills: skills.slice(0, 12),
          softSkills: softSkills.slice(0, 12),
        },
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
