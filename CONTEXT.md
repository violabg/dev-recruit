# CONTEXT — dev-recruit vocabulary

DevRecruit is an AI-assisted technical recruitment platform: the person responsible for a position defines the position and its hiring path, triages the candidates, plans one live session per phase with one or more interviewers, reads their feedback and decides whether to advance or stop after each phase, then records the final decision. AI helps (position description draft, phase preparation, CV triage summary, evaluation of exercise answers, voice transcription) but never decides and is always corrected by a person. The UI is in Italian; code is in English.

This file describes **Fase 6** (`next-steps/FASE6_PLAN.md`): vocabulary and rules describe the app after that plan. Code that contradicts this file is the code to change. Rules live in `knowledge/` (read through the knowledge catalogue); this file only resolves terms.

## Glossary

| Term | Code symbol | Italian UI label | Meaning |
|---|---|---|---|
| Position | `Position` | Posizione / Posizioni | A job opening: title, description, engagement type, status, responsible, its hiring path |
| Responsabile della posizione | `Position.ownerId` | Responsabile | The user who triages, gives advance/stop and records the final decision for that position. Set at creation (default: the creator), editable. `createdBy` is the author only |
| Tipo di ingaggio | `Position.engagementType` (`EngagementType`) | Assunzione interna · Risorsa esterna | `internal` · `external` (agency, consultancy). Changes the proposed path template and the final phase; no other agency feature |
| Modello di percorso | `PathTemplate`, `PathTemplatePhase` | Modello di percorso | Reusable path template, managed only in the admin area: ordered phase names and types. Reached from the position through `Position.pathTemplateId` |
| Percorso della posizione | `PositionPhase` | Percorso; Fase | The ordered phases of one position, copied from a path template and then editable (add, remove, reorder); each optional, any order; only names, types and order at creation |
| Tipo di fase | `PhaseType` | Conoscitivo · Tecnico · Finale | `screening` · `technical` · `final` |
| Preparazione della fase | `PhasePreparation` | Preparazione della fase; "da preparare" | One per phase, shared by every candidate of the phase: checklist and questions, optional exercise, default interviewers. Never holds anything taken from one candidate. A phase without it is "da preparare" |
| Tipo di voce della preparazione | `PreparationItemKind` | — | `checklist` · `question` |
| Voce della preparazione | `PhasePreparationItem` | — | One checklist item or one question of a phase preparation: text, order, origin (`manual` or `position`) |
| Domande personalizzate | `SessionPreparationItem` | Domande personalizzate | Questions for one candidate in one session, from their CV and its gaps (origin `cv`, `resume_gap` or `manual`); editable while the session is planned |
| Origine della voce | `PreparationItemOrigin` | Manuale · Dalla posizione · CV · Lacuna CV | `manual` · `position` (generated from the position text) · `cv` · `resume_gap`; the last two only on personalized questions |
| Intervistatori predefiniti | `PhasePreparationInterviewer` | Intervistatori predefiniti | Users proposed when a session of the phase is planned; editable in the planning form |
| Candidato | `Candidate` | Candidato / Candidati | A person applying; never signs in; stays available for other positions |
| Candidatura | `Application` | Candidatura / Candidature | One candidate for one position: stage, triage, practical information, phases, final decision |
| Stato della candidatura | `Application.stage` (`ApplicationStage`) | Triage · In fase · Assunto · Ingaggiato · Scartato | `triage` · `in_phases` · `hired` · `engaged` · `rejected` |
| Triage | `Application.stage = triage` | Triage | Fixed step before the phases: the responsible reads CV and application form and chooses *in selezione* or *scartato* with a reason |
| Fase della candidatura | `ApplicationPhase` | Fase | One application in one `PositionPhase`: its session, the feedbacks, the advance/stop outcome |
| Stato della fase | `ApplicationPhaseStatus` | Da pianificare · Sessione pianificata · In attesa · Avanti · Stop | `pending` · `session_planned` · `awaiting_decision` · `advanced` · `stopped` |
| Avanti / stop | `ApplicationPhase.outcome` (`PhaseOutcome`) | Avanti · Stop | `advance` · `stop`. Given by the responsible: advance after every feedback of the session is submitted; stop at any moment, with a reason |
| Sessione di fase | `PhaseSession` | Sessione | At most one active per application phase: date, duration, meeting link (Teams or similar), status, panel, personalized questions. A cancelled or no-show session stays as history and the phase can be replanned. The exercise is opened from here |
| Stato della sessione | `SessionStatus` | Pianificata · In corso · Conclusa · Annullata · Non presentata | `scheduled` · `in_progress` · `completed` · `cancelled` · `no_show` |
| Intervistatore | `SessionInterviewer` | Intervistatori | A user of the app in a session. All equal, no lead/observer; any of them can open the exercise |
| Riscontri | `SessionFeedback` | Riscontri; Scrivi i riscontri · Invia | What one interviewer writes on one session: checklist ticks, notes (typed or dictated), opinion (`opinion`, "Andresti avanti con questa persona?"), exercise points (`exerciseScores`) and overall outcome, practical information that emerged (`SessionFeedback.practicalInfo`). Never a decision |
| Stato dei riscontri | `SessionFeedbackStatus` | Bozza · Inviato | `draft` · `submitted` |
| Voce dei riscontri | `SessionFeedbackItem` | — | Tick and note on one preparation item, in one interviewer's feedback |
| Esito dell'esercizio nei riscontri | `SessionFeedback.exerciseOutcome` (`ExerciseOutcome`) | Positivo · Parziale · Negativo · Non svolto | `positive` · `partial` · `negative` · `not_taken` |
| Informazioni pratiche | `Application.practicalInfo` | Informazioni pratiche | RAL attesa (tariffa giornaliera for external resources), preavviso, disponibile dal, modalità, località. Collected early, usually in the screening phase. Edited only by the responsible, who sees what the interviewers reported in their feedbacks |
| Modalità di lavoro | `WorkMode` | Sede · Ibrido · Remoto | `onsite` · `hybrid` · `remote` |
| Motivo | `Reason` | Motivo / Motivi | Admin-managed list (unique `label`, `order`, `isActive`) used by a triage discard, a phase stop and a final rejection, each with an optional note |
| Decisione finale | `Application.decision` (`DECISION_OUTCOME_VALUES`) | Decisione finale | One page with the outcomes of every phase; recorded by the responsible |
| Esito finale | `Application.decision` | Assunto · Ingaggiato · Scartato | `hired` (internal) · `engaged` (external) · `rejected`. Internal: RAL and contract; external: rate and duration |
| Attore | `User.actor` (`ActorType`) | Responsabile · Intervistatore · Amministratore | `owner` · `interviewer` · `admin`. Fixed per person, independent of the better-auth `role` (kept in step by `setUserActor`); it selects the sidebar (`navGroupsFor`), the home and "Le mie azioni" |
| Modalità POC | `POC_MODE=true`, `isPocMode()` | — | Environment flag that only adds the user selector; the login stays required |
| Selettore utente | `components/dashboard/user-selector.tsx`, `selectPocUserAction`, cookie `dr-poc-user`, `resolvePocUser` | "Stai usando l'app come: …" | Header control, under POC mode and for a signed-in administrator only (`requireSignedInAdmin`), that changes who they act as: identity, actor, area, sidebar, "Le mie azioni", author of feedbacks and decisions. A missing or banned choice falls back to the signed-in user |
| Area di lavoro | `app/dashboard` | — | The area of the current actor; the sidebar shows only that actor's entries |
| Area admin | `/admin` (`app/admin`), `lib/services/admin-corrections.ts` | Area admin | Same shell as the working area. A list, a detail/edit page and a delete per entity (users with their actor, positions and phases, path templates, candidates, applications, sessions, feedbacks, decisions, exercises and questions, reasons), with open, edit and delete (a user with interview participations is banned, never deleted). Flow state rules do not bind it: it is where corrections happen |
| Correzione admin | — | — | A change made in the admin area that the working area refuses: reopening a feedback, undoing an advance/stop, changing a decision, reopening a rejected application |
| Le mie azioni | `getActionCenterData`, `getActionCenterForUser` | Le mie azioni | Home of the working area. Responsible (positions where `ownerId` is the current user): CV da valutare, fasi pronte per avanti/stop, candidati in fase senza sessione, fasi da preparare, decisioni finali, plus in attesa di riscontri (completed sessions waiting on colleagues' feedback), riscontri da scrivere and sessioni in arrivo when participating. Interviewer: fasi da preparare, riscontri da scrivere, sessioni in arrivo (all pending in-progress and scheduled sessions, soonest first) |
| Bacino dei candidati | `addApplicationToPosition` | Aggiungi a un'altra posizione | From a stopped or discarded application, a new application for another position that starts at triage; the old one stays with its reason |
| Esercizio | `Exercise` | Esercizio / Esercizi; sidebar "Libreria" › Esercizi | Ordered set of questions of one phase (`Exercise.positionPhaseId`, unique), with an optional time limit. Reused only by copying it into a phase without one ("Copia un esercizio esistente"). "Quiz" and "Test" never name it |
| Svolgimento dell'esercizio | `ExerciseAttempt` (`ExerciseAttemptStatus`) | Svolgimento dell'esercizio; Apri esercizio | One candidate's sitting of one exercise, opened by an interviewer during a `PhaseSession`; token valid only for that session; answers, scored by the interviewers in their feedback |
| Valutazione del CV | `Evaluation` with `candidateId` + `positionId` | Sintesi del CV / Punteggio di idoneità | AI summary used as a triage help: fit score, strengths, weaknesses |
| Valutazione dell'esercizio | `Evaluation` with `exerciseAttemptId` | Valutazione dell'esercizio | Read-only: the app writes none. The AI scores one answer at a time and stores nothing; the interviewer keeps or corrects the points in the feedback |
| Question | `Question` (DB row); `FlexibleQuestion` / `SavedQuestion` / `Question` (schema types) | Domanda / Domande | A reusable question; in forms and AI output the DB id is carried as `dbId` |
| Exercise question link | `ExerciseQuestion` | — | Exercise ↔ Question link with `order` |
| Favorite question | `Question.isFavorite` | Preferite, Domande Preferite | Question kept for reuse; survives removal from its exercise |
| Public application | `applyAsCandidateAction` | Unisciti al nostro team! | Public form where candidates apply with a CV; an email already known adds the application to the existing candidate |
| Resume | `Candidate.resumeUrl` | Curriculum Vitae / Curriculum / CV | PDF stored in Cloudflare R2 |
| Exercise attempt token | `ExerciseAttempt.token` | — (part of the link) | The candidate's only credential, in the public link `/recruiting/<token>` |
| Answer | `ExerciseAttempt.answers` | — | Stored per Question id |
| Voice answer | `transcribeAudioAction` | — | Recorded audio transcribed to text; also for an interviewer's notes and feedback |
| Fit score | `Evaluation.fitScore` | Punteggio di idoneità | AI fit judgement of the CV, stored 0–10 |
| Dettaglio per risposta | `Evaluation.answerEvaluations` | — | For every evaluated question of an exercise attempt: score 0–10, strengths, weaknesses |
| Agenda | `/dashboard/agenda`, `SECTIONS.agenda` | Agenda; Solo i miei | Scheduled and in-progress sessions, by day. An interviewer sees only their sessions; the responsible sees all, with the "Solo i miei" toggle. A presentation filter, never a permission |
| Preset | `Preset` | Preset; sidebar "Libreria" › Preset; editor card "Smart Question Presets" | Saved recipe for generating one AI question of a given type |
| Reference data | `ReferenceData` | Dati di riferimento; sidebar "Libreria" › Dati di riferimento | Editable pick lists (languages, frameworks, databases, tools, soft skills, contract types, experience levels) |
| User | `User` (Better Auth) | Utente | Staff account with an actor; signs in only with Microsoft Entra ID, bound by the Entra object id (`Account`, `providerId: "microsoft"`). Added at `/admin/users` from the directory, or picked as interviewer (`entra:<oid>`). Demo users from the seed have no Microsoft account and are reached only through the selector |
| Directory Spindox | `lib/services/microsoft-directory.ts` (Microsoft Graph), `/api/directory/users`, `ENTRA_ID_PREFIX` | Dipendente Spindox | Active employees of the Spindox Entra tenant: who may sign in, and the source of a user's name, email, job title and department |
| Profilo | `/dashboard/profile`, `getProfile` | Profilo | Read-only view of the signed-in user's own `User` row |

## Enums and status values

Engagement type (`EngagementType`): `internal` Assunzione interna · `external` Risorsa esterna.

Phase type (`PhaseType`): `screening` Conoscitivo · `technical` Tecnico · `final` Finale.

Application stage (`ApplicationStage`): `triage` Triage · `in_phases` In fase · `hired` Assunto · `engaged` Ingaggiato · `rejected` Scartato.

Application phase status (`ApplicationPhaseStatus`): `pending` Da pianificare · `session_planned` Sessione pianificata · `awaiting_decision` In attesa · `advanced` Avanti · `stopped` Stop.

Phase outcome (`PhaseOutcome`): `advance` Avanti · `stop` Stop.

Session status (`SessionStatus`): `scheduled` Pianificata · `in_progress` In corso · `completed` Conclusa · `cancelled` Annullata · `no_show` Non presentata.

Feedback status (`SessionFeedbackStatus`): `draft` Bozza · `submitted` Inviato.

Exercise outcome (`ExerciseOutcome`): `positive` Positivo · `partial` Parziale · `negative` Negativo · `not_taken` Non svolto.

Work mode (`WorkMode`): `onsite` Sede · `hybrid` Ibrido · `remote` Remoto.

Preparation item kind (`PreparationItemKind`): `checklist` · `question`.

Preparation item origin (`PreparationItemOrigin`): `manual` Manuale · `position` Dalla posizione (phase preparation only) · `cv` CV · `resume_gap` Lacuna CV (personalized questions only).

Actor (`ActorType`): `owner` Responsabile · `interviewer` Intervistatore · `admin` Amministratore.

Position status (`Position.status`): `draft` Bozza · `open` Aperta · `closed` Chiusa.

Decision outcome (`DECISION_OUTCOME_VALUES`): `hired` Assunto · `engaged` Ingaggiato · `rejected` Scartato.

Question type (`QuestionType`): `multiple_choice` Scelta multipla · `open_question` Domanda aperta · `code_snippet` Snippet di codice · `behavioral_scenario` Scenario comportamentale · `codebase` Codebase (manuale, al massimo una per esercizio, con URL Git o archivio ZIP e timer indipendente; sempre mostrata come fase pratica finale, esclusa da AI e preset).

Difficulty (1–5): Molto Facile · Facile · Medio · Difficile · Molto Difficile.

Preset tuning values: expected response length `short` Breve · `medium` Media · `long` Lunga; distractor complexity `simple` Semplice · `moderate` Moderato · `complex` Complesso; bug type `syntax` Sintassi · `logic` Logica · `performance` Performance · `security` Sicurezza; code complexity `basic` Base · `intermediate` Intermedio · `advanced` Avanzato.

Reference data categories: `programmingLanguage` Linguaggi · `framework` Framework · `database` Database · `tool` Strumenti (all feed `Position.skills`) · `soft_skill` Soft Skills (`softSkills`) · `contract_type` Tipi Contratto (`contractType`) · `experience_level` Livelli Esperienza (`experienceLevel`).

## Ambiguities

- **Posizione vs Fase della posizione vs Fase della candidatura.** The position (`Position`) owns `PositionPhase` rows (the path). The application's progress through them is `ApplicationPhase`, one per application and phase; it holds the session and the outcome. Never call a `PositionPhase` a candidate's phase.
- **Modello di percorso vs Percorso.** `PathTemplate` is the reusable admin template; the `PositionPhase` rows are its copy on one position and are edited there.
- **Triage vs fase.** Triage is the fixed step before the path, recorded on the application's stage; it is never a `PositionPhase`.
- **Esercizio vs Svolgimento.** The exercise (`Exercise`) is the template of one phase (time limit lives here); the sitting (`ExerciseAttempt`) is created by an interviewer for one `PhaseSession` and its token is valid only there.
- **Esercizio vs test.** "Test" means only software tests (vitest, `tests/`); never the exercise.
- **Candidato vs Candidatura.** The candidate is the person; the application is that person's candidacy for one position and carries the stage, the triage, the phases and the decision.
- **Riscontri vs Valutazione.** "Riscontri" (`SessionFeedback`) are what an interviewer writes; "Valutazione" is only an AI `Evaluation` of a CV or an exercise. A feedback has the interviewer's opinion, which decides nothing, and no score per criterion.
- **Motivo vs nota.** The reason (`Reason`) comes from the admin list and is required; the note is optional free text attached to the same discard, stop or rejection.
- **Attore vs ruolo.** `User.actor` is the person's fixed role in the flow; `User.role` is the better-auth role and only follows it. The login is always required, and there is no permission system: exactly three checks exist (admin area by actor, feedback by the session's interviewers, decisions by the position's responsible). Any other filter by actor is presentation.
- **Utente autenticato vs utente selezionato.** The signed-in user owns the session; under POC mode an administrator can act as the selected user. The selection never replaces the session, and the admin-only POC controls check the signed-in user.
- **Preparazione della fase vs domande personalizzate.** The phase preparation (`PhasePreparation`) is shared by every candidate of the phase; personalized questions (`SessionPreparationItem`) belong to one candidate's session. Never put a CV-derived item in the phase preparation.
- **Informazioni pratiche della candidatura vs dei riscontri.** `Application.practicalInfo` is the responsible's record; `SessionFeedback.practicalInfo` is what one interviewer heard. Nothing copies one into the other.
- **Responsabile vs proprietario della candidatura.** The responsible belongs to the position; there is no recruiter in charge per application and no "Solo le mie" on applications.
- **Valutazione del CV vs valutazione dell'esercizio.** Two rows of the same `Evaluation` table: the CV one (`candidateId` + `positionId`) is the triage summary; the exercise one (`exerciseAttemptId`) scores the answers of an exercise attempt.
- **Question `id` vs `dbId`.** `dbId` is the Question row id inside form/AI objects; `id` there is a client-only key.
- **"Position"** always means the job opening, never an ordering (`ExerciseQuestion.order`, `PhasePreparationItem.order`).
- **User vs Candidate.** Users are staff accounts; candidates never sign in and use only the public pages.

## Code-area map

| Area | Holds |
|---|---|
| `app/dashboard/` | Working area of the current actor: positions and their phases, candidates, applications with their stop-by-stop history, sessions and feedbacks, agenda, decision, "Le mie azioni", library (exercises, presets, reference data) |
| `app/admin/` | Admin area: one folder per entity (users, positions, path-templates, candidates, applications, sessions, feedbacks, decisions, exercises, questions, reasons) with list, detail/edit and delete; `requireAdminPage` on every page |
| `app/recruiting/` | Public candidate pages: apply form and single-position apply, exercise attempt by token |
| `app/auth/` | "Accedi con Microsoft" page and sign-in error page |
| `app/api/` | Route handlers: auth library (Microsoft sign-in), command search, directory search, assistant, resume-evaluation stream, position-description stream |
| `proxy.ts` | Redirects every visitor without a session to `/auth/login?callbackUrl=…`, except `/auth`, `/recruiting`, `/guida` (and `/storyboard`, in development only); same in both modes |
| `lib/data/` | Cached reads, one module per entity; `pagination.ts` (`toPaging`, `pageMeta`, `paginate`, `parsePageParam`) |
| `lib/actions/` | Server actions, one module per entity, plus `run-action.ts` |
| `lib/services/` | Domain logic without Next.js: positions and paths, candidates, applications and phases, sessions and feedback, decisions, exercises, questions, presets, reference data, exercise attempts and evaluations, exercise-question sync, reasons, users and user deletion, Microsoft directory and directory provisioning, R2 storage, logger, `UserError`, `findOrThrow` |
| `lib/services/ai/` | AI layer: `generate.ts`, `models.ts`, `core.ts`, `prompts.ts`, `evaluation-prompts.ts`, `streaming.ts`, `transcription.ts`, `retry.ts`, `sanitize.ts`, `types.ts` |
| `lib/schemas/` | Zod schemas and inferred types (barrel `index.ts`) |
| `lib/utils/` | `action-result.ts`, `cache-utils.ts` (invalidation plans), `dates.ts` (every displayed date format), `exercise-attempt-utils.ts`, `application-stage.ts`, `application-story.ts`, `question-utils.ts`, `question-prompt-helpers.ts`, `exercise-form-utils.tsx`, `exercise-picker.ts`, `preset-icons.ts`, `token.ts`, `session-status.ts`, `entra.ts` (`entra:<oid>` refs), `auth-errors.ts` (sign-in error messages) |
| `lib/presentation/` | Presentation modules: labels, options and badge tints of every state (stage, phase, position status, session, decision, actor, action queues), `fullName` |
| `lib/routes.ts` | Every page URL (`routes.*`), typed as `Route`; links, redirects, breadcrumbs, revalidation and assistant links build on it |
| `lib/` root | `auth.ts`, `auth-server.ts` (`getCurrentUser`, `getSignedInUser`, `requireUser`, `requireAdmin`, `requireSignedInAdmin`, `requireAdminPage`), `poc.ts` (`isPocMode`, `POC_USER_COOKIE`), `db.ts` (the client `db`), `db-pool.ts`, `db-query.ts` (`countRows`, `containsPattern`), `db-types.ts` (row and enum types), `utils.ts` (`getInitials`), `zod-config.ts`, `constants/` |
| `lib/prisma/` | Generated Prisma contract and types — do not edit |
| `prisma/` | `contract.prisma` (the schema), `migrations/` (baseline and the procedure `README.md`), `seed.ts`, `load-env.ts`, `make-admin.ts` (`pnpm user:make-admin`) and `link-entra-user.ts` (`pnpm user:link-entra`) |
| `components/ui/`, `components/ui/rhf-inputs/` | UI primitives and react-hook-form field wrappers |
| `components/dashboard/` | Shell shared by working and admin area (`app-shell.tsx`, sidebar, breadcrumbs, `sections.ts` with `NAV_BY_ACTOR`, `user-selector.tsx`, action center) |
| `components/admin/` | Admin-area lists (`defineAdminList`, `AdminListHeader`, `AdminListFallback`, `AdminListTable`) and forms |
| `components/<entity>/` | Feature components; root files `page-header.tsx`, `breadcrumbs.ts` (trail helpers), `url-filters.tsx` (URL-bound search, selects, reset), `skeletons.tsx` |
| `hooks/` | Client hooks: `use-action.ts` (every server action call), `use-url-params.ts` (list state in the URL), exercise editor, AI generation, autosave |
| `tests/` | Vitest tests mirroring the source tree; `setup.ts`, `mocks/` |
| `knowledge/` | Project knowledge documents (changed only by the knowledge-builder role) |
| `agentic-system/` | Agentic runtime; sessions in `agentic-system-sessions/` |

## Aperto

- The route and slug of the position board, the phase preparation and the final decision page.
