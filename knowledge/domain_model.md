---
title: "domain model"
tier: "MustHave"
keywords: ["domain model","entities","quiz","question","candidate","application","stage","assessment","position status","evaluation","preset","migration","business rules"]
intent: "Always: entities, relations, cascades and business rules of Fase 6 (position path and phase preparation, phases and sessions, interviewers and feedbacks, triage, reasons, practical information, final decision, live test, evaluation kinds, personalized session questions, access with login always required, POC header selector and exactly three checks, admin corrections, responsible of the position, actor per person, accounts, sessions and MCP tokens, environments and the shared resume bucket, Italian)."
editable: true
---
# Domain model and business rules

## Aggregates

- `Position` owns `PositionPhase` rows (its path), copied from a `PathTemplate`; each phase owns one `PhasePreparation` and at most one `Quiz`.
- `Application` = one `Candidate` for one `Position`; owns `ApplicationPhase` rows, one per position phase the candidate reaches; each `ApplicationPhase` owns its `PhaseSession` rows, at most one active (`scheduled` or `in_progress`) at a time; cancelled and no-show sessions stay as history.
- `PhaseSession` owns `SessionInterviewer`, `SessionPreparationItem` (personalized questions of that candidate) and `SessionFeedback` rows; each `SessionFeedback` owns `SessionFeedbackItem` rows.
- `Position.ownerId` is the responsible of the position: set at creation (default: the creator), editable. `createdBy` is the author only.
- `Evaluation` is polymorphic: CV triage summary (`candidateId` + `positionId`) or test evaluation (`assessmentId`).
- `Question` is reusable and shared across quizzes; order lives on the `QuizQuestion` link; the link carries no criteria.
- `PathTemplate` (unique `name`, optional `description`) owns 1–10 `PathTemplatePhase` rows (`name`, `type` `PhaseType`, `order` unique per template; deleted with the template by cascade). It is a template only: copied into a position, never read again, and editing or deleting it never touches a position's phases.
- `Reason` is a flat admin list (unique `label`, `order`, `isActive`) with no relation of its own; applications and phases cite it by id. An inactive reason is kept for the rows that cite it and is not offered for new ones.

## Access: login always, three checks

- The login is always required: the request proxy redirects every visitor without a session to `/auth/login?callbackUrl=…`, except the public prefixes (`/auth`, `/recruiting`, `/guida`, `/.well-known`). No permission system beyond the three checks below.
- `POC_MODE=true` (environment variable, read by `isPocMode()`) only adds the header selector, never bypasses the session. `getCurrentUser()` reads the session first; under the flag, `resolvePocUser(prisma, cookieUserId, signedInUser)` makes the app act as the user stored in the `dr-poc-user` cookie (identity, actor, own data, admin area for an `admin`). A missing, stale or banned selection falls back to the signed-in user. `requireUser()` throws `UNAUTHENTICATED` only when there is no session.
- The selector writes the cookie through `selectPocUserAction` (refused outside POC mode or for a missing or banned user) and sends the person to `/admin` for an `admin`, `/dashboard` otherwise. It stores nothing about the flow.
- `User.actor` (`ActorType`: `owner` Responsabile, `interviewer` Intervistatore, `admin` Amministratore) is fixed per person and independent of the better-auth `role`; `setUserActor` is its only writer and keeps `role` in step (`admin` ↔ `"admin"`, otherwise `"user"`), as `makeAdmin` does. The actor decides the sidebar (`navGroupsFor(actor)`), the home and "Le mie azioni".
- Exactly three checks exist, each a `UserError` (or not-found for admin pages). Only the first reads the actor; the other two read a relation:
  1. the admin area opens only for `actor = admin` (`requireAdmin` for actions, `requireAdminPage` on every admin page, because a layout does not re-run on client navigations);
  2. only an interviewer of the session writes or submits a feedback of that session;
  3. only the responsible of the position (`Position.ownerId`) triages, gives advance/stop and records the final decision.
  No other action checks the actor, a role or ownership. Hiding a menu entry is presentation, never a check.
- Views may filter by the current actor for presentation ("Le mie azioni", the interviewer's Agenda, "Solo i miei"); such a filter never decides what a user is allowed to open or change.
- Independence is a page choice: a session page shows the interviewer only CV, application form, phase checklist and questions, the session's personalized questions, test and meeting link — never previous phases' feedbacks, decisions, reasons, triage note or practical information already recorded.
- In a panel an interviewer never sees another interviewer's feedback before submitting their own. The rule is written in the page, not enforced as a permission.
- An interviewer may record practical information that emerged in the call in their own feedback; they never see what is already recorded.
- There is no recruiter in charge per application: the responsible belongs to the position.
- Candidates are not users: public routes only.
- MCP tools authenticate with the OAuth bearer token and act as its user; a token scope limits the token, never a role. Which actor an MCP call acts as is not decided (see Aperto).

## Users and accounts

- Accounts are better-auth email and password accounts, in both modes. No email is sent: an administrator verifies the email and resets the password.
- Sessions expire after 7 days, refresh once older than 1 day, hard stop 30 days from creation.
- Demo users from the seed have no password and no account row: they cannot sign in, they are chosen with the selector by a signed-in user.
- Users are managed in the admin area (`/admin/users`): list, detail with actor, email verification, password reset, ban/unban and sessions.
- At least one active administrator always exists: the last non-banned `admin` can neither lose the actor nor be banned. An administrator never bans themself and never changes their own actor.
- Users are never deleted (they author positions, feedbacks and decisions): ban them instead. A ban is permanent, carries a reason and ends the user's sessions. Banned users are never offered as interviewers.
- The admin area edits the actor of a person; nothing else in the flow can.

## Admin corrections

- The flow's state rules (transitions, locks, "cannot delete", "final") bind the working area only. The admin area may edit any field of any entity, reopen a submitted feedback, undo an advance/stop, change or clear a final decision and reopen a rejected application.
- The admin area (`/admin`, same shell as the working area) has a list, a detail/edit page and a delete for users, positions, path templates, candidates, applications, sessions, feedbacks, decisions, tests, questions and reasons. It deletes any entity except users (they are banned). A delete follows the database cascades and the cache rules of a delete.
- Admin writes on flow entities go through the `admin*` functions of the admin-corrections service (`adminUpdatePosition`, `adminDeleteApplication`, `adminUpdateDecision`, `adminUpdateFeedback` …); reasons and path templates have their own actions and services. Never raw Prisma from a page. Each invalidates the same caches as the flow action it overrides and records nothing extra (no audit trail in the POC).
- Question content is edited only in the test editor (`saveQuiz`); the admin area only deletes a question.

## Candidates and applications

- A candidate has 1–10 applications not closed; every position id MUST exist.
- No candidate state: no `Candidate.status`, badge or primary ordering. The situation of a candidate is the stage of their furthest application. Only candidate flag: `doNotContact` (+ note): it never blocks anything; triage and "Aggiungi a un'altra posizione" show it as a warning.
- Sources: the public form (CV required) or manual insertion with a CV.
- `Application.stage` is `triage` at creation. Triage is the fixed step before any phase: the responsible reads CV and form and chooses *in selezione* or *scartato*.
- *In selezione* → `in_phases` and the candidate enters the first phase of the path. *Scartato* → `rejected` with a `Reason` and an optional note.
- Public apply matches the normalised email (lower case, trimmed): an existing email attaches the application to that candidate and refreshes the CV; a candidate already applied to that position gets a confirmation with nothing created; the response is identical in every case. `Candidate.email` is unique.
- **Bacino**: from a stopped or rejected application, "Aggiungi a un'altra posizione" creates a new `Application` for the chosen position that starts at `triage`. The old application stays with its reason and note. Nothing is copied.
- Practical information (expected salary or daily rate, notice period, available from, work mode, location) is collected early, usually in the screening phase. An interviewer records what emerged in their own feedback (`SessionFeedback.practicalInfo`); only the responsible edits `Application.practicalInfo`, seeing what the submitted feedbacks report. Nothing copies one into the other automatically.
- Closed (`hired`, `engaged`, `rejected`) never changes automatically and is never reopened from the working area: reopening is an admin correction; the flow's way back is "Aggiungi a un'altra posizione".
- Withdrawing an application is not a stage: a candidate who withdraws is recorded with the reason `Ritirato dal candidato`.

## Position lifecycle and path

- `Position.status`: `draft`, `open`, `closed`. Only `open` appears in the public form and accepts public applications; `closed` keeps its applications and everything on them.
- A position with at least one application cannot be deleted; close it instead.
- `Position.engagementType`: `internal` (assunzione interna) or `external` (agenzia, consulenza). It changes the proposed `PathTemplate` and the final phase; no other agency feature.
- Creation records title, description, engagement type, path template and responsible. The phases are copied as names and types and then editable: add (name and type), remove and reorder. A phase that an application has already reached cannot be removed from the working area.
- `PathTemplate` is managed only in the admin area (`savePathTemplate`; "Esiste già un modello con questo nome"). The seed ships *Standard dev* (Conoscitivo → Tecnico → Finale), *Junior* (Conoscitivo → Tecnico), *Consulente esterno* (Tecnico → Finale).
- No scorecard, no criteria matrix, no weights: every phase has its own checklist. Never reintroduce a position-level criterion, verified criteria or a computed overall score.

## Phase preparation

- One `PhasePreparation` per `PositionPhase`: checklist items and questions (`PhasePreparationItem`: `kind`, `text`, `order`, `origin` `manual` or `position`), the optional `Quiz` of the phase (`Quiz.positionPhaseId`) and the default interviewers (`PhasePreparationInterviewer`).
- The phase preparation is shared: a phase prepared once serves every candidate that reaches it, so it NEVER holds anything taken from one candidate.
- A phase without a preparation is "da preparare" on the position board. It appears in the responsible's "Le mie azioni" when the first candidate is about to enter it. Planning a session in an unprepared phase warns with the link "Prepara la fase" but never blocks.
- AI generation of checklist and questions from the position description is a proposal only; a person saves it.
- **Personalized questions** belong to one session (`SessionPreparationItem`: `text`, `order`, `origin` `cv`, `resume_gap` or `manual`, `sourceRef`). They come from that candidate's CV and its gaps only — never from tests or previous phases, which the interviewer must not see. AI proposes, an interviewer or the responsible edits and saves; they are editable only while the session is `scheduled`.
- A test belongs to one phase. Reusing it in another phase or position is a copy (`saveQuiz` without `dbId`s); the responsible creates and edits tests in the working area.

## Application phases and sessions

- When a candidate enters a phase, an `ApplicationPhase` is created in `pending`. Its status follows `ApplicationPhaseStatus`: `pending` → `session_planned` (a session is scheduled) → `awaiting_decision` (every feedback of the session submitted) → `advanced` or `stopped`.
- One active `PhaseSession` per application phase: date, duration, meeting link (Teams or similar), status, panel. Participants are 1–10 users, all equal (`SessionInterviewer`), no lead and no observer; any of them can open the test.
- `SessionStatus`: `scheduled` → `in_progress` (start) → `completed` (end); cancel and no-show only from `scheduled`; any other transition is a `UserError`. No working-area action deletes a session.
- A cancelled or no-show session sends the application phase back to `pending`: a new session can be planned, and the old one stays as history with its feedbacks.
- Reschedule only from `scheduled`: changes date, duration, link and interviewers of the same session and increments `sequence`; past dates are allowed. Feedback drafts already written stay on the session.
- No email is sent: the summary and the `.ics` are shared by hand.
- Scheduling is refused on a closed application. A participant who already wrote a feedback cannot be removed.
- **Test always live**: with a test, an interviewer opens "Apri test" during the call, pastes the link in the Teams chat, and the candidate answers online during the call — also by voice with transcription. The responses land in the feedbacks of the phase and the link is valid only for that session. Without a test, the interviewer records the answers in the feedback form, live or as a summary at the end.
- `SessionFeedback` is one interviewer's own record of one session: checklist ticks and notes per preparation item (`SessionFeedbackItem`), free notes, the overall test outcome (`TestOutcome`), practical information if it emerged. No decision field, no recommendation, no score per item.
- An interviewer sees only their own feedback until submitted; submission (`SessionFeedbackStatus`: `draft` → `submitted`) publishes it and locks it for everyone, author included. No action reopens a submitted feedback.
- Advance/stop is the responsible's (`PhaseOutcome`). **Advance** requires every feedback of the active session submitted; it moves to the next phase, or to the final decision after the last one. **Stop** is allowed at any moment of the phase (candidate withdrew, salary out of budget), requires a `Reason` and an optional note, and closes the application as `rejected`. A given outcome is undone only by an admin correction.

## Decisions

- The final decision is one page showing the outcome of every phase. It records `Application.decision` (`hired` assunto for an internal position, `engaged` ingaggiato for an external one, `rejected` scartato with a reason), `decidedBy`, `decidedAt`, the reason and note of a rejection, and the economic terms: RAL and contract for an internal position, rate and duration for an external one.
- Only the responsible records it, and only after the last phase of the path is `advanced`. A rejection before that is a stop of the current phase. The decision never computes a score and never reads a weight.
- A recorded decision is final for the flow: changing it is an admin correction.

## Assessments (live test)

- The `token` is the candidate's only credential: candidate-facing actions look up by token and never call `requireUser()`. The token is bound to one `PhaseSession` (`Assessment.phaseSessionId`) and is valid only while that session is live.
- Lifecycle: `pending` → `in_progress` (start, `startedAt`) → `completed` (`completedAt`, only through `closeAssessment`); `cancelled` only when the application or the session is closed, never by hand.
- `expired` is derived, never stored: NEVER compute expiry by hand. Use `assessmentState`, `acceptsAnswers` (60 s grace, `EXPIRY_GRACE_SECONDS`) and `getRemainingSeconds`. Running out of time ends as `completed` and the given answers count.
- Answers are keyed by Question id: multiple choice = option index, code = `{ code }`, open and behavioral = text.
- Multiple choice is corrected automatically. Open and code answers can get an AI evaluation that the interviewer corrects by hand. The interviewer writes the overall outcome of the test in the feedback (`TestOutcome`).

## Evaluations

- Two kinds: the CV triage summary (one per candidate + position, existing application only) and the test evaluation (one per assessment).
- CV summary: `fitScore` (AI returns 0–100, stored `Math.round(fitScore / 10)`, i.e. 0–10), strengths, weaknesses, narrative. It helps the responsible at triage; it never decides and has no per-criterion part.
- Test evaluation: `answerEvaluations` keyed by Question id (`{ score 0–10, strengths, weaknesses }`) and `quizScore` (0–100). A person corrects it; the stored scores are never the decision.
- `recommendation` and `notes` ("Note manuali") stay free text of an evaluation; `criteriaAssessment` and the per-criterion CV score do not exist.

## Question library, tests and presets

- `Quiz` is one position phase's test: title, optional time limit, ordered `QuizQuestion` links. The word "Quiz" never appears in the UI.
- Question write path is unchanged: a quiz is written only by `saveQuiz` (create and edit) or a copy; `syncQuizQuestions` is the only writer of `QuizQuestion`. `dbId` means update in place; strip it to copy. A question dropped from a quiz is deleted only when not a favorite and linked by no other quiz.
- Favorites are linked by putting them in the editor with their `dbId`; no dedicated action.
- `Preset`: no relations; the client spreads its fields as generation options and the server never loads a preset by id while generating.

## Schema changes

- Prisma Migrate only: every schema change is a versioned migration committed with the code that needs it. NEVER `prisma db push` (it drops and recreates a renamed table and loses its rows).
- Renaming is `ALTER TABLE … RENAME` in the migration. A backfill is SQL in the same migration, before the removal of the columns it reads.
- A migration never removes users: existing accounts keep signing in. Adding `User.actor` backfilled `admin` from `role = 'admin'`; everyone else defaults to `interviewer`.
- `pnpm db:reset` wipes the database: only for a development or demo database, never one with real users.
- The seed is idempotent (upsert by unique key) and never touches rows it did not create. It creates the five demo users (Anna Conti `owner`; Marco Rossi, Giulia Bianchi, Luca Ferri `interviewer`; Admin Demo `admin`), the reasons (Fit/motivazione, Competenze tecniche, Aspettative economiche, Disponibilità/tempi, Ritirato dal candidato, Posizione chiusa, Altro) and the three path templates. Each step that adds an entity extends the seed with its demo rows.

## Environments and storage

- One Neon database with two branches: `production` and `development`. Locally `DATABASE_URL` in `.env.local` points to `development`; production variables live in the hosting project settings.
- Next.js loads the env files itself. The Prisma CLI and the seed load `.env.local`, then `.env`, through the Prisma env loader, and never overwrite a value already set, so `.env.local` wins.
- Resumes (CV) live in one Cloudflare R2 bucket (`R2_BUCKET_NAME`) shared by both environments. Key `resumes/{candidateId}/{timestamp}.{ext}`; `Candidate.resumeUrl` stores the public URL and the key is recovered from it.
- The R2 object is deleted when its candidate is deleted and when the CV is replaced. A missing object is ignored; a failed delete is logged and never blocks the database change.
- A `development` branch created from production holds production rows, `resumeUrl` included: deleting such a candidate, or replacing its CV, in development deletes the production file.

## Language

- All user-facing text is Italian: UI, toasts, `UserError`, custom Zod messages, AI content. Identifiers and JSON field names stay English.
- UI names: `Quiz` **Test**, `Assessment` **Test**, `PositionPhase` **Fase**, `ApplicationPhase` **Fase della candidatura**, `PhaseSession` **Sessione**, `PhasePreparation` **Preparazione della fase**, `SessionFeedback` **Riscontri**, `PathTemplate` **Modello di percorso**, `Reason` **Motivo**, `ActorType` **Attore**. **Valutazione** names only an AI `Evaluation`.
- NEVER write "quiz", "kit", "guida colloquio", "scheda", "scorecard", "criteri", "colloquio" or "round" in UI text, toasts or `UserError` messages: the live conversation is a "sessione". Identifiers keep their English names.

## Prohibitions

- NEVER add a decision, a recommendation or a score to `SessionFeedback`: the interviewer records, the responsible decides.
- NEVER show an interviewer another interviewer's feedback before they submit their own, nor any previous phase's material.
- NEVER store a candidate-derived item (CV, CV gap) in the shared `PhasePreparation`: it goes on the session.
- NEVER add an actor check beyond the three of "Access".
- NEVER compute an overall score, a weight or a per-criterion value: the scorecard is gone.
- NEVER send the candidate a test outside a live session, or reuse a session's token in another session.
- NEVER read assessment evaluations by `Evaluation.candidateId`: that filter returns CV summaries only.
- NEVER name the session `Interview`, `LiveInterview` or `Round` (the live page uses `PhaseSession`).
- NEVER confuse `Preset` with `ReferenceData`.
- NEVER delete a candidate, or replace a CV, copied from production while working on `development`: test with candidates created there.

## Aperto

- Which actor an MCP call acts as, and whether a token can act for an interviewer.
