---
title: "domain model"
tier: "MustHave"
keywords: ["domain model","entities","exercise","question","candidate","application","stage","exercise attempt","position status","evaluation","preset","migration","business rules"]
intent: "Always: aggregates, business rules and invariants of the selection flow (path and phase preparation, phase readiness, sessions and feedbacks, triage, advance/stop, final decision, exercises and exercise attempts, evaluations), access with the three permission checks, actors (MCP included), users, admin corrections, schema changes, environments and Italian UI vocabulary."
editable: true
---
# Domain model and business rules

## Aggregates

- `Position` owns its path (`PositionPhase` rows), copied from a `PathTemplate` at creation. A template is never linked back: editing or deleting it never changes a position.
- Each phase has at most one `PhasePreparation`, shared by every candidate of the phase, and at most one `Exercise`. An exercise always belongs to one phase: it is reused only by copying it into a phase that has none, never as a copy without a phase.
- `Application` = one `Candidate` for one `Position` (unique pair). It owns one `ApplicationPhase` per phase reached; each owns its `PhaseSession` rows, at most one active at a time; cancelled and no-show sessions stay as history.
- `PhaseSession` owns its panel, its personalized questions, one `SessionFeedback` per panel member and at most one `ExerciseAttempt`.
- `Position.ownerId` is the responsible of the position; `createdBy` is the author only. No one owns an application.
- `Evaluation` is either the CV triage summary (candidate + position) or an exercise evaluation (exercise attempt). Exercise evaluations are never found by `candidateId`.
- `Question` is shared across exercises; order lives on the `ExerciseQuestion` link.
- `Reason` is an admin list cited by applications and phases. A cited reason is retired by deactivating it (a delete clears its citations); only active reasons are accepted for new triage, stop or rejection.
- Candidates are not users: they reach public routes only.

## Access and actors

- Login is always required. `POC_MODE` only adds the header selector, which chooses who the web app acts as (falling back to the signed-in user), never whether there is a session.
- `User.actor` (Responsabile, Intervistatore, Amministratore) is fixed per person and read from the database on every request. The better-auth `role` mirrors it (`admin` ↔ `"admin"`, else `"user"`) and code reads both: change them together through the user service, never one alone.
- Exactly three permission checks on the current user:
  1. the admin area (and any admin-only page outside it) opens only for the `admin` actor;
  2. only a panel member writes and submits their own feedback of that session;
  3. only the responsible of the position triages, gives advance/stop and records the final decision.
  Everything else (positions, phases, preparations, exercises, questions, presets, reference data, scheduling, personalized questions, practical information) is open to every enabled user, Intervistatore included.
- Not permission checks, and allowed: account state (verified, not banned, MCP enabled) and eligibility of a target user (default interviewers of a phase must have the `interviewer` actor; banned users are never offered).
- The actor shapes views only (sidebar, home, "Le mie azioni", agenda filter, MCP payloads). Hiding an entry is presentation, never a check.
- Independence is a view rule: for a session an interviewer sees only CV, application form, phase preparation, the session's personalized questions, exercise and meeting link. Never the application stage or final decision, previous phases' feedbacks, outcomes, reasons, triage note or recorded practical information, and never another interviewer's feedback before submitting their own.
- MCP: a call acts as the OAuth token's user, with that user's actor (Intervistatore included), never as the cookie session or the POC selection. Every tool is open to every actor; the actor only shapes what reads return, and checks 2–3 still apply because tools call the same services. A token scope limits the token, not a role.
- MCP never records triage, advance/stop or a final decision, never deletes, never messages candidates: the model prepares drafts and a person confirms them.

## Users

- Email and password accounts. No email is ever sent: an administrator verifies emails and resets passwords.
- Users are never deleted: they are banned (permanent; ends their sessions and MCP tokens).
- At least one active administrator always exists. An administrator never bans themself and never changes their own actor or email verification.
- Seeded demo users have no password: they are chosen only through the selector.

## Admin corrections

- The flow's state rules (transitions, locks, "final", "cannot delete") bind the working area only. The admin area may edit any field, undo any flow state (reopen a feedback or an application, undo an outcome, change or clear a decision) and delete any entity except users.
- Admin writes go through a service (admin corrections, or the entity's own service such as reasons; never raw Prisma from a page or action) and invalidate like the flow action they override. No audit trail.

## Candidates and applications

- No candidate status: a candidate's situation is the stage of their furthest application. `doNotContact` is a warning, never a block.
- `Candidate.email` is unique and normalised. The public application answers identically in every case (new, known email, already applied); a known email attaches new applications and never overwrites the candidate's identity.
- An application starts at triage. The responsible chooses *in selezione* (enters the first phase) or *scartato* (closed with a reason).
- A closed application never changes automatically and never reopens from the working area. Withdrawal is a reason, not a stage. Bacino: "Aggiungi a un'altra posizione" creates a new application at triage on another position; nothing is copied.
- Practical information: an interviewer records what emerged in their own feedback; the application's practical information is edited separately. Nothing copies one into the other.

## Position and path

- Status moves only draft → open, open → closed, closed → open; the rule is in the position service. Only an `open` position accepts public applications. A position with applications is closed, never deleted, in the working area.
- `engagementType` (internal hire or external resource) picks the proposed template and the allowed final outcome; it is fixed once the position has an application.
- Phases are editable (add, remove, reorder). A phase already reached by an application is never removed and keeps the same phases before it (current and next phase derive from the order); unreached phases reorder freely after it. Removing a phase removes its preparation and exercise.
- No scorecard, criteria, weights or overall score: each phase has its own checklist.

## Phase preparation

- Shared by every candidate of the phase: NEVER holds anything derived from one candidate.
- A phase is prepared when it has at least one checklist item and at least one default interviewer; questions and exercise are optional. One shared readiness rule feeds every "da preparare" view (position, "Le mie azioni" of responsible and interviewers, MCP). An unprepared phase warns with the link "Prepara la fase", never blocks scheduling.
- Saved whole with an optimistic version: items and interviewers are replaced, not merged.
- Personalized questions belong to one session, come only from that candidate's CV and its gaps, and are editable only while the session is scheduled.

## Phases and sessions

- `ApplicationPhase.status` is derived: every session or feedback change recomputes it in the same transaction; only advance and stop write a final status. Never set it by hand.
- Session transitions follow the shared transition rule; any other is a `UserError`. Cancel and no-show make the phase plannable again. No working-area action deletes a session.
- Starting a session snapshots its content: one draft feedback per panel member, with the preparation items and personalized questions copied. Later preparation edits never reach a started session.
- A feedback is one interviewer's record: no decision, recommendation or score. It is submitted only after the session ends, with the exercise outcome when the phase has an exercise, and is then locked for everyone.
- Advance (responsible) requires the phase to await a decision: no active session and every feedback of the last completed session submitted. It moves to the next phase, or to the final decision after the last. Stop is allowed at any moment until the last phase is advanced (then the discard is the final decision), needs a reason, cancels the active session and exercise attempt, and closes the application as rejected.
- No email is sent: the session summary and `.ics` are shared by hand.

## Final decision

- Recorded once per application, by the responsible, only after the last phase is advanced. The outcome must match the engagement type; economic terms are stored for that outcome only. Changing it is an admin correction.

## Exercise attempt

- The token is the candidate's only credential, bound to one session and accepted only while that session is in progress. One exercise attempt per session: "Apri esercizio" reuses it.
- An exercise is taken only live, during the session, through the exercise of the session's phase.
- Expiry is derived, never stored: use the shared exercise-attempt helpers, never compute it by hand. Running out of time completes the attempt with the given answers.
- An evaluation is written once. AI scores are an aid; the interviewer records the exercise outcome in the feedback.

## Schema and data

- Prisma Migrate only: every schema change is a versioned migration committed with its code. NEVER `prisma db push`. A rename is `ALTER TABLE … RENAME` (constraints and indexes renamed too, so `migrate diff` stays empty); a backfill is SQL in the same migration. Table names are plural snake_case through `@@map`. A migration never removes users.
- The seed and `pnpm db:reset` are for development and demo databases only: the seed resets its own demo rows and upserts the default presets by name, never deleting presets users created. A new entity extends the seed with demo rows.
- One Neon database with `production` and `development` branches; `.env.local` wins over `.env`.
- One R2 bucket holds the CVs of both environments. Deleting a candidate or replacing a CV deletes the file (a failed delete is logged, never blocks). On a `development` branch copied from production this deletes production files.

## Language

- All user-facing text is Italian (UI, toasts, `UserError`, Zod messages, AI content); identifiers and JSON fields stay English.
- UI names: `Exercise` is **Esercizio**, `ExerciseAttempt` **Svolgimento dell'esercizio**, `ExerciseOutcome` **Esito dell'esercizio**, `PhaseSession` **Sessione**, `SessionFeedback` **Riscontri**; **Valutazione** names only an AI `Evaluation`.

## Prohibitions

- NEVER write "quiz", "test" (for the exercise), "kit", "guida colloquio", "scheda", "scorecard", "criteri", "colloquio" or "round" in user-facing text.
- NEVER add a permission check on actor, role or ownership beyond the three of "Access and actors".
- NEVER add a decision, recommendation or score to a feedback, or compute an overall score or weight.
- NEVER store candidate-derived content in a phase preparation.
- NEVER open an exercise outside a live session or reuse a session's token.
- NEVER create an exercise without a phase, or a second exercise on a phase (`UserError`).
- NEVER confuse `Preset` with `ReferenceData`.
- NEVER delete a candidate or replace a CV copied from production while on `development`: test with candidates created there.
