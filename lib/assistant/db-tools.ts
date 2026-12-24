import type { CurrentUser } from "@/lib/auth-server";
import {
  getActionCenterForUser,
  getApplicationFor,
  getApplicationsByPosition,
  getFilteredApplications,
} from "@/lib/data/applications";
import {
  getCandidatePickerOptions,
  getCandidateWithDetails,
} from "@/lib/data/candidates";
import { getExerciseData, getExercises } from "@/lib/data/exercises";
import { getCandidateNotifiedAt, getProposedResume } from "@/lib/data/follow-ups";
import { getPathTemplates } from "@/lib/data/path-templates";
import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById, getPositions } from "@/lib/data/positions";
import { getAllPresets } from "@/lib/data/presets";
import { getActiveReasons } from "@/lib/data/reasons";
import { getPositionFieldOptions } from "@/lib/data/reference-data";
import {
  getAgendaSessions,
  getSessionFeedbackPage,
  getSessionPreparationFor,
} from "@/lib/data/sessions";
import { getSelectableUsers } from "@/lib/data/users";
import { getApplicationStagePresentation } from "@/lib/presentation/application-stage";
import { fullName } from "@/lib/presentation/person";
import { PHASE_TYPE_LABEL } from "@/lib/presentation/phase";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import { ACTOR_TYPE_LABEL } from "@/lib/presentation/user";
import { db } from "@/lib/db";
import type { SessionStatus } from "@/lib/db-types";
import { routes } from "@/lib/routes";
import { APPLICATION_STAGE_VALUES } from "@/lib/schemas/application";
import { baseSchemas } from "@/lib/schemas/base";
import { UserError } from "@/lib/services/user-error";
import { viewerOf } from "@/lib/services/visibility";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { formatSessionDateTime } from "@/lib/utils/session-calendar";
import { tool } from "ai";
import { z } from "zod";
import { actionCenterSummary } from "./action-center";
import { loadCandidateCvText } from "./cv";
import {
  buildApplicationView,
  buildCandidateView,
  buildSessionFeedbackView,
  buildSessionView,
} from "./views";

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

const getPhasePreparationInputSchema = z.object({
  positionPhaseId: baseSchemas.id,
});

const listApplicationsInputSchema = z.object({
  search: z.string().trim().max(100, "Ricerca di al massimo 100 caratteri").optional(),
  stage: z
    .enum(["all", ...APPLICATION_STAGE_VALUES])
    .default("all")
    .describe("Filtra per stato candidatura."),
  positionId: baseSchemas.id.optional(),
  page: z.number().int().min(1, "La pagina parte da 1").default(1),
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
  status: z
    .enum([
      "active",
      "scheduled",
      "in_progress",
      "completed",
      "cancelled",
      "no_show",
      "all",
    ])
    .default("active")
    .describe(
      'Filtro stato: "active" (pianificate e in corso, default), uno stato preciso (es. "completed" per sessioni concluse/riscontri), oppure "all".',
    ),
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

const getSessionFeedbackInputSchema = z.object({
  sessionId: baseSchemas.id,
});

const searchCandidatesInputSchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, "Ricerca di al massimo 100 caratteri")
    .optional()
    .describe("Nome, cognome o indirizzo email del candidato da cercare."),
});

const getCandidateInputSchema = z.object({
  candidateId: baseSchemas.id,
  includeCv: z
    .boolean()
    .default(false)
    .describe("true solo se l'utente chiede esplicitamente il testo del CV."),
});

const listExercisesInputSchema = z.object({
  search: z.string().trim().max(100, "Ricerca di al massimo 100 caratteri").optional(),
  positionId: baseSchemas.id.optional(),
  experienceLevel: z.string().trim().max(100).optional(),
  page: z.number().int().min(1, "La pagina parte da 1").default(1),
});

const getExerciseInputSchema = z.object({
  exerciseId: baseSchemas.id,
});

const listPresetsInputSchema = z.object({
  search: z.string().trim().max(100, "Ricerca di al massimo 100 caratteri").optional(),
});

const listReasonsInputSchema = z.object({});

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

const LIST_PAGE_SIZE = 12;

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

async function readFollowUps(applicationId: string, candidateId: string) {
  const [notifiedAt, proposed] = await Promise.all([
    getCandidateNotifiedAt(applicationId, candidateId),
    getProposedResume(candidateId),
  ]);
  return { notifiedAt, newResumeAt: proposed?.receivedAt ?? null };
}

const readers = {
  action_center: readTool({
    description:
      "Il lavoro che aspetta l'utente, con le code del suo attore. Responsabile: CV da valutare, fasi pronte per avanti/stop, candidati senza sessione, fasi da preparare, decisioni finali, candidati da avvisare dell'esito, nuovi CV ricevuti da accettare o scartare e candidature in attesa di riscontri. Intervistatore: fasi da preparare, riscontri da scrivere, sessioni in arrivo.",
    inputSchema: actionCenterInputSchema,
    async handler(user) {
      return actionCenterSummary(await getActionCenterForUser(user));
    },
  }),

  list_positions: readTool({
    description:
      "Le posizioni con responsabile e numero di candidature, filtrabili per titolo, stato (draft, open, closed, all) e solo le proprie (mineOnly), 12 per pagina.",
    inputSchema: listPositionsInputSchema,
    async handler(user, input) {
      const page = await getPositions({
        search: input.search,
        status: input.status,
        ...(input.mineOnly ? { ownerId: user.id } : {}),
        page: input.page,
        pageSize: LIST_PAGE_SIZE,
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

  get_phase_preparation: readTool({
    description:
      "La preparazione condivisa di una fase del percorso: checklist, domande della fase, intervistatori predefiniti ed eventuale esercizio collegato.",
    inputSchema: getPhasePreparationInputSchema,
    async handler(_user, input) {
      const prep = await getPhasePreparation(input.positionPhaseId);
      if (!prep) throw new UserError("Fase non trovata");

      const checklist = prep.items
        .filter((item) => item.kind === "checklist")
        .map((item) => item.text);
      const questions = prep.items
        .filter((item) => item.kind === "question")
        .map((item) => item.text);
      const path = routes.positionPhase(prep.positionId, prep.positionPhaseId);

      return {
        summary: lines(
          `${prep.phaseName} (${PHASE_TYPE_LABEL[prep.phaseType]}): ${checklist.length} voci checklist, ${questions.length} domande, ${prep.interviewers.length} intervistatori${prep.exercise ? `, esercizio: ${prep.exercise.title}` : ""}.`,
          `Apri in dev-recruit: ${path}`,
        ),
        data: {
          positionPhaseId: prep.positionPhaseId,
          positionId: prep.positionId,
          phaseName: prep.phaseName,
          phaseType: prep.phaseType,
          phaseTypeLabel: PHASE_TYPE_LABEL[prep.phaseType],
          version: prep.version,
          checklist,
          questions,
          interviewers: prep.interviewers,
          exercise: prep.exercise
            ? {
                exerciseId: prep.exercise.id,
                title: prep.exercise.title,
                path: routes.exercise(prep.exercise.id),
                editPath: routes.exerciseEdit(prep.exercise.id),
              }
            : null,
          path,
        },
      };
    },
  }),

  list_applications: readTool({
    description:
      "Elenca le candidature filtrabili per nome/email candidato, stato (triage, in_phases, hired, engaged, rejected, all) e posizione, 12 per pagina (solo Responsabile e Amministratore). Non espone email né punteggi.",
    inputSchema: listApplicationsInputSchema,
    async handler(user, input) {
      if (user.actor === "interviewer") {
        throw new UserError("Accesso non disponibile");
      }
      const page = await getFilteredApplications({
        search: input.search,
        stage: input.stage,
        positionId: input.positionId,
        page: input.page,
        pageSize: LIST_PAGE_SIZE,
      });

      return {
        summary: page.applications.length
          ? page.applications
              .map(
                (app) =>
                  `${fullName(app.candidate)} · ${app.position.title} (${getApplicationStagePresentation(app.stage).label}) — applicationId ${app.id}`,
              )
              .join("\n")
          : "Nessuna candidatura trovata.",
        data: {
          applications: page.applications.map((app) => ({
            applicationId: app.id,
            candidateId: app.candidate.id,
            candidateName: fullName(app.candidate),
            positionId: app.position.id,
            positionTitle: app.position.title,
            ownerName: app.position.owner?.name ?? null,
            stage: getApplicationStagePresentation(app.stage).label,
            stageCode: app.stage,
            path: routes.application(app.id),
          })),
          totalCount: page.totalCount,
          currentPage: page.currentPage,
          totalPages: page.totalPages,
        },
      };
    },
  }),

  get_application: readTool({
    description:
      "Una candidatura: candidato, posizione, fasi (applicationPhaseId) e sessioni. Al responsabile anche i riscontri inviati (feedbacksHidden: true = inviati ma nascosti finché l'utente non invia il proprio), se il candidato è stato avvisato dell'esito (candidateNotice) e se c'è un nuovo CV in attesa (newResume); a un intervistatore solo le sue sessioni. Mai la decisione finale né punteggi. Il testo del CV solo con includeCv: true.",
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
      const application = buildApplicationView(
        detail,
        cvText,
        detail.access === "interviewer"
          ? undefined
          : await readFollowUps(detail.id, detail.candidate.id),
      );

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
      'Le sessioni filtrabili per stato ("active" = pianificate e in corso [default], "scheduled", "in_progress", "completed", "cancelled", "no_show", "all"), candidatura e data; con mineOnly solo quelle in cui l\'utente è intervistatore.',
    inputSchema: listSessionsInputSchema,
    async handler(user, input) {
      const status = input.status ?? "active";
      const from = input.from ? new Date(input.from) : undefined;
      const to = input.to ? new Date(input.to) : undefined;
      const onlyMine = input.mineOnly || user.actor === "interviewer";

      let filtered: Array<{
        sessionId: string;
        applicationId: string;
        scheduledAt: Date;
        durationMinutes: number;
        status: SessionStatus;
        meetingUrl: string | null;
        candidateName: string;
        positionTitle: string;
        phaseName: string;
        interviewers: { userId: string; name: string }[];
      }>;

      if (status === "active") {
        const rows = await getAgendaSessions();
        filtered = rows.filter((row) => {
          if (input.applicationId && row.applicationId !== input.applicationId)
            return false;
          if (from && row.scheduledAt < from) return false;
          if (to && row.scheduledAt > to) return false;
          if (onlyMine) {
            return row.interviewers.some(
              (interviewer) => interviewer.userId === user.id,
            );
          }
          return true;
        });
      } else {
        const applicationId = input.applicationId;
        const rows = await db.orm.public.PhaseSession.with(
          (q) => status !== "all" && q.where({ status }),
        )
          .with(
            (q) =>
              applicationId &&
              q.where((s) => s.applicationPhase.some({ applicationId })),
          )
          .with((q) => from && q.where((s) => s.scheduledAt.gte(from)))
          .with((q) => to && q.where((s) => s.scheduledAt.lte(to)))
          .with(
            (q) =>
              onlyMine &&
              q.where((s) => s.interviewers.some({ userId: user.id })),
          )
          .select(
            "id",
            "scheduledAt",
            "durationMinutes",
            "status",
            "meetingUrl",
          )
          .include("interviewers", (s) =>
            s.select("userId").include("user", (u) => u.select("name")),
          )
          .include("applicationPhase", (p) =>
            p
              .select("applicationId")
              .include("positionPhase", (p) => p.select("name"))
              .include("application", (a) =>
                a
                  .select("id")
                  .include("candidate", (c) =>
                    c.select("firstName", "lastName"),
                  )
                  .include("position", (p) => p.select("title")),
              ),
          )
          .orderBy((s) => s.scheduledAt.desc())
          .limit(LIST_PAGE_SIZE)
          .all();

        filtered = rows.map((row) => ({
          sessionId: row.id,
          applicationId: row.applicationPhase.applicationId,
          scheduledAt: row.scheduledAt,
          durationMinutes: row.durationMinutes,
          status: row.status,
          meetingUrl: row.meetingUrl,
          candidateName: fullName(row.applicationPhase.application.candidate),
          positionTitle: row.applicationPhase.application.position.title,
          phaseName: row.applicationPhase.positionPhase.name,
          interviewers: row.interviewers.map((entry) => ({
            userId: entry.userId,
            name: entry.user.name,
          })),
        }));
      }

      return {
        summary: filtered.length
          ? filtered
              .map(
                (row) =>
                  `${row.candidateName} · ${row.positionTitle} · ${row.phaseName} · ${formatSessionDateTime(row.scheduledAt)} [${SESSION_STATUS_PRESENTATION[row.status].label}] (sessionId ${row.sessionId})`,
              )
              .join("\n")
          : "Nessuna sessione trovata con i filtri richiesti.",
        data: {
          sessions: filtered.map((row) => ({
            sessionId: row.sessionId,
            applicationId: row.applicationId,
            scheduledAt: row.scheduledAt,
            durationMinutes: row.durationMinutes,
            status: row.status,
            statusLabel: SESSION_STATUS_PRESENTATION[row.status].label,
            meetingUrl: row.meetingUrl,
            candidateName: row.candidateName,
            positionTitle: row.positionTitle,
            phaseName: row.phaseName,
            interviewers: row.interviewers.map(
              (interviewer) => interviewer.name,
            ),
            path: routes.session(row.sessionId),
            feedbackPath: routes.sessionFeedback(row.sessionId),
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

  get_session_feedback: readTool({
    description:
      "Lo stato del proprio riscontro (bozza o inviato) e dell'eventuale tentativo di esercizio in una sessione, nel rispetto della regola di indipendenza: mai i riscontri dei colleghi, mai il token dell'esercizio né punteggi numerici.",
    inputSchema: getSessionFeedbackInputSchema,
    async handler(user, input) {
      const live = await getSessionFeedbackPage(
        input.sessionId,
        viewerOf(user),
      );
      if (!live) throw new UserError("Sessione non trovata");

      const view = buildSessionFeedbackView(live);
      const feedbackState = view.myFeedback
        ? `Riscontro personale: ${view.myFeedback.status}`
        : view.isInterviewer
          ? "Riscontro personale: non ancora compilato"
          : "Non sei tra gli intervistatori di questa sessione";
      const attemptState = view.exerciseAttempt
        ? `Esercizio: ${view.exerciseAttempt.status} (${view.exerciseAttempt.answeredCount}/${view.exerciseAttempt.totalQuestions} risposte)`
        : null;

      return {
        summary: lines(
          `${view.candidateName} · ${view.positionTitle} · ${view.phaseName} (${view.status})`,
          feedbackState,
          attemptState,
          `Apri riscontri: ${view.feedbackPath}`,
        ),
        data: { feedback: view },
      };
    },
  }),

  search_candidates: readTool({
    description:
      "Cerca candidati nel bacino per nome, cognome o indirizzo email (solo Responsabile e Amministratore). Restituisce ID, nome, eventuale avviso 'Non ricontattare' e candidature attuali, senza esporre l'email in chiaro.",
    inputSchema: searchCandidatesInputSchema,
    async handler(user, input) {
      if (user.actor === "interviewer") {
        throw new UserError("Accesso non disponibile");
      }
      const all = await getCandidatePickerOptions();
      const matched = all.filter((candidate) =>
        matchesAllTokens(
          `${fullName(candidate)} ${candidate.email}`,
          input.search,
        ),
      );
      const shown = matched.slice(0, LIST_PAGE_SIZE);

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

  get_candidate: readTool({
    description:
      "Dettaglio di un candidato nel bacino (solo Responsabile e Amministratore): nome, stato CV, eventuale avviso 'Non ricontattare' con nota ed elenco candidature con applicationId. newResume avvisa di un nuovo CV ancora da accettare. Mai email, link CV grezzi né punteggi. Testo CV solo con includeCv: true.",
    inputSchema: getCandidateInputSchema,
    async handler(user, input) {
      if (user.actor === "interviewer") {
        throw new UserError("Accesso non disponibile");
      }
      const candidate = await getCandidateWithDetails(input.candidateId);
      if (!candidate) throw new UserError("Candidato non trovato");

      const cvText = input.includeCv
        ? await loadCandidateCvText(candidate.id)
        : undefined;
      const view = buildCandidateView(candidate, cvText);

      return {
        summary: lines(
          `${view.name}${view.doNotContact ? " [Non ricontattare]" : ""}: ${view.applications.length} ${view.applications.length === 1 ? "candidatura" : "candidature"}.`,
          `Apri in dev-recruit: ${view.path}`,
        ),
        data: { candidate: view },
      };
    },
  }),

  list_exercises: readTool({
    description:
      "Elenca gli esercizi nella libreria, filtrabili per titolo, posizione o livello di esperienza, 12 per pagina.",
    inputSchema: listExercisesInputSchema,
    async handler(_user, input) {
      const page = await getExercises({
        search: input.search ?? "",
        sort: "newest",
        filter: input.experienceLevel ?? "all",
        positionId: input.positionId,
        page: input.page,
        pageSize: LIST_PAGE_SIZE,
      });

      return {
        summary: page.exercises.length
          ? page.exercises
              .map(
                (ex) =>
                  `${ex.title} (${ex.questionCount} domande${ex.timeLimit ? `, ${ex.timeLimit} min` : ""}${ex.positions?.title ? `, ${ex.positions.title}` : ""}) — exerciseId ${ex.id}`,
              )
              .join("\n")
          : "Nessun esercizio trovato.",
        data: {
          exercises: page.exercises.map((ex) => ({
            exerciseId: ex.id,
            title: ex.title,
            timeLimit: ex.timeLimit,
            questionCount: ex.questionCount,
            positionId: ex.positionId,
            positionTitle: ex.positions?.title ?? null,
            experienceLevel: ex.positions?.experienceLevel ?? null,
            path: routes.exercise(ex.id),
            editPath: routes.exerciseEdit(ex.id),
          })),
          totalCount: page.totalCount,
          currentPage: page.currentPage,
          totalPages: page.totalPages,
        },
      };
    },
  }),

  get_exercise: readTool({
    description:
      "Dettaglio di un esercizio: titolo, limite di tempo, posizione collegata ed elenco delle domande con tipologia.",
    inputSchema: getExerciseInputSchema,
    async handler(_user, input) {
      const result = await getExerciseData(input.exerciseId);
      if (!result) throw new UserError("Esercizio non trovato");

      const { exercise, position } = result;
      const path = routes.exercise(exercise.id);
      const editPath = routes.exerciseEdit(exercise.id);

      return {
        summary: lines(
          `${exercise.title} (${exercise.questions.length} domande${exercise.timeLimit ? `, ${exercise.timeLimit} min` : ""}) — ${position.title}`,
          `Apri in dev-recruit: ${path}`,
        ),
        data: {
          exercise: {
            exerciseId: exercise.id,
            title: exercise.title,
            timeLimit: exercise.timeLimit,
            position: {
              id: position.id,
              title: position.title,
              experienceLevel: position.experienceLevel,
              path: routes.position(position.id),
            },
            questions: exercise.questions.map((q, index) => ({
              index: index + 1,
              id: q.dbId ?? null,
              type: q.type,
              typeLabel: getQuestionTypeLabel(q.type),
              question: truncate(q.question, 220),
              language: q.language ?? null,
              isFavorite: Boolean(q.isFavorite),
            })),
            path,
            editPath,
          },
        },
      };
    },
  }),

  list_presets: readTool({
    description:
      "Elenca i preset salvati per la generazione di domande AI, filtrabili per nome, etichetta o tag.",
    inputSchema: listPresetsInputSchema,
    async handler(_user, input) {
      const all = await getAllPresets();
      const matched = all.filter((preset) =>
        matchesAllTokens(
          `${preset.name} ${preset.label} ${preset.tags.join(" ")}`,
          input.search,
        ),
      );
      const shown = matched.slice(0, LIST_PAGE_SIZE);

      return {
        summary: shown.length
          ? shown
              .map(
                (preset) =>
                  `${preset.label} (${getQuestionTypeLabel(preset.questionType)}, diff. ${preset.difficulty}/5) — presetId ${preset.id}`,
              )
              .join("\n")
          : "Nessun preset trovato.",
        data: {
          totalCount: matched.length,
          presets: shown.map((preset) => ({
            presetId: preset.id,
            name: preset.name,
            label: preset.label,
            description: preset.description,
            questionType: preset.questionType,
            questionTypeLabel: getQuestionTypeLabel(preset.questionType),
            difficulty: preset.difficulty,
            tags: preset.tags,
            isDefault: preset.isDefault,
            path: routes.preset(preset.id),
          })),
        },
      };
    },
  }),

  list_reasons: readTool({
    description:
      "Elenca i motivi attivi utilizzabili per scarto in triage, stop di fase o decisione finale di scarto.",
    inputSchema: listReasonsInputSchema,
    async handler() {
      const reasons = await getActiveReasons();
      return {
        summary: reasons.length
          ? reasons.map((r) => `${r.label} (reasonId ${r.id})`).join("\n")
          : "Nessun motivo attivo configurato.",
        data: {
          reasons: reasons.map((r) => ({
            reasonId: r.id,
            label: r.label,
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
