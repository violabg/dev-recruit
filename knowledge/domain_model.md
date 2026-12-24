---
title: "domain model"
tier: "MustHave"
keywords: ["domain model","entities","exercise","question","candidate","application","stage","exercise attempt","position status","evaluation","preset","migration","business rules"]
intent: "Always: aggregates, business rules and invariants of the selection flow (path and phase preparation, phase readiness, sessions and feedbacks, triage, advance/stop, final decision, exercises and exercise attempts, evaluations), access guards and visibility rules, actors, users, admin corrections and history, schema changes, environments and Italian UI vocabulary."
editable: true
---
# Domain model and business rules

## Aggregates

- `Position` owns its path (`PositionPhase` rows), copied from a `PathTemplate` at creation. A template is never linked back: editing or deleting it never changes a position.
- Each phase has at most one `PhasePreparation`, shared by every candidate of the phase, and at most one `Exercise`. `Exercise.positionPhaseId` is nullable: an exercise can be detached from its phase (`detachExerciseFromPhase`) and stays in the library, while existing attempts keep pointing to it. Reusing an exercise copies it into a phase that has none.
- `Application` = one `Candidate` for one `Position` (unique pair). It owns one `ApplicationPhase` per phase reached; each owns its `PhaseSession` rows, at most one active at a time (`assertNoActiveSession`, admin corrections and their undo included); cancelled and no-show sessions stay as history.
- `PhaseSession` owns its panel, its personalized questions, one `SessionFeedback` per panel member and at most one `ExerciseAttempt`.
- `Position.ownerId` is the responsible of the position; `createdBy` is the author only. No one owns an application. `PositionTransfer` records responsible transfers.
- `Evaluation` is the CV triage summary (candidate + position), the only one the app writes. A row linked to an exercise attempt is written and shown nowhere; only the admin correction that deletes it knows it.
- `Question` is shared across exercises; order lives on the `ExerciseQuestion` link.
- `Reason` is an admin list cited by applications and phases. A cited reason is retired by deactivating it (a delete clears its citations); only active reasons are accepted for new triage, stop or rejection.
- `AdminCorrection` records off-flow admin edits and deletions with before/after row snapshots, reason, undo link and `seenAt`.
- Candidates are not users: they reach public routes only.

## Access and actors

- Login is always required, only through Microsoft Entra ID: Spindox tenant, active employees found in the directory, no guests. A session counts only for a non-banned user bound to a Microsoft account. `POC_MODE` only adds the header selector, offered to signed-in administrators only, which chooses who the web app acts as (falling back to the signed-in user), never whether there is a session.
- `User.actor` (Responsabile, Intervistatore, Amministratore) is fixed per person and read from the database on every request. The better-auth `role` mirrors it (`admin` ↔ `"admin"`, else `"user"`) and code reads both: change them together through the user service, never one alone.
- Write access is enforced in services by the access guards (each also verifies the user is enabled, verified and not banned):
  - `assertAdmin`: admin area, permanent deletions, shared presets and reference data.
  - `assertOrganizer`: position's responsible or admin (position, path, default interviewers, official practical info, session planning).
  - `assertPhasePreparer`: responsible, phase's default interviewers or admin.
  - `assertExerciseEditor`: `assertPhasePreparer` when attached to a phase, else `assertOrganizer` (library exercise).
  - `assertSessionMember`: responsible, session's panel or admin (personalized questions, no-show).
  - `assertConductor`: session's panel or admin (the responsible only when on the panel).
  - Own feedback and exercise scores: panel member only (`requireSessionInterviewer`).
  - Triage, advance/stop and final decision: position's responsible only (`assertPositionOwner`).
- Eligibility of a target user is separate: default interviewers of a phase must have the `interviewer` actor; banned users are never offered.
- The actor shapes views only (sidebar, home, "Le mie azioni", agenda filter). Hiding an entry is presentation, never an access check.
- Read visibility (`applicationFor`, `sessionFor`, `seesColleagueFeedback`) is applied after cached reads:
  - An interviewer reads an application only when on the panel of one of its sessions, and only candidate name, CV and their own sessions — never email, stage, final decision, other phases, outcomes, reasons, triage note or practical info.
  - Another responsible reads the application without official practical info, and for the final decision sees outcome, date and author only (no reason, note or economic terms).
  - On a session panel, colleagues' submitted feedback, exercise points and AI proposals stay hidden until the viewer submits their own (who already sent is shown); off the panel, every Responsabile and admin read it as it arrives.

## Users

- Identity is the Entra object id (`Account` with `providerId: "microsoft"`, unique `accountId`), never the email: no password, no linking by email. Name, email, job title and department come from the directory at each sign-in; the app never edits them.
- A user exists before their first sign-in only when provisioned from the directory: an administrator adds an employee with an actor, or an organizer picks one as interviewer (`entra:<oid>` in an interviewer list, resolved after `assertOrganizer`, created as `interviewer`). A local email not bound to that oid is refused, never linked.
- A user who took part in interviews (default interviewer of a phase, session panel, feedback) is only banned (permanent; ends their sessions). Any other user can be deleted (`deleteUser`): their owned and authored records move first to an active recipient, an `owner` or `admin` when positions are owned.
- At least one active administrator always exists. An administrator never bans or deletes themself and never changes their own actor.
- Seeded demo users have no Microsoft account: they are chosen only through the selector.

## Admin corrections and history

- The flow's state rules (transitions, locks, "final", "cannot delete") bind the working area only, except one active session per phase. The admin area may edit any field, undo flow state (reopen a feedback or an application, undo an outcome, change or clear a decision) and delete any entity (users only under the rule in Users).
- Admin writes go through a service (admin corrections or the entity's own service, never raw Prisma from a page or action), require a reason, and record before/after row snapshots in `AdminCorrection`.
- Application-level corrections snapshot the whole application tree and can be undone (`undoCorrection`) while every touched row still holds its `after` values and whatever contained a row to put back still exists. Non-application entity corrections (position, phase, candidate, exercise, question) snapshot that row only, so deleting one cannot be undone from history.
- The position's responsible sees corrections on their applications until marking them seen (`markCorrectionSeen`).

## Candidates and applications

- No candidate status: a candidate's situation is the stage of their furthest application. `doNotContact` is a warning, never a block.
- `Candidate.email` is unique and normalised. The public application answers identically in every case (new, known email, already applied); a known email attaches new applications and never overwrites the candidate's identity or CV: the CV sent waits as a proposal (`proposedResumeUrl`), accepted or discarded by any Responsabile or administrator (`settleProposedResume`).
- An application starts at triage. The responsible chooses *in selezione* (enters the first phase) or *scartato* (closed with a reason).
- A closed application never changes automatically and never reopens from the working area. Withdrawal is a reason, not a stage. Bacino: "Aggiungi a un'altra posizione" creates a new application at triage on another position; nothing is copied.
- A closed application stays in "Candidati da avvisare" of its responsible until the candidate is marked as told (`setCandidateNotified`); a notice counts only for the closure it follows (`candidateNotifiedAt` not older than `stageChangedAt`), so every stage change stamps `stageChangedAt`. `doNotContact` candidates are left out.
- Practical information: an interviewer records what emerged in their own feedback; the application's practical information is edited separately. Nothing copies one into the other.

## Position and path

- Status moves only draft → open, open → closed, closed → open; the rule is in the position service. Only an `open` position accepts public applications. A position with applications is closed, never deleted, in the working area.
- `engagementType` (internal hire or external resource) picks the proposed template and the allowed final outcome; it is fixed once the position has an application.
- Phases are editable (add, remove, reorder). A phase already reached by an application is never removed and keeps the same phases before it (current and next phase derive from the order); unreached phases reorder freely after it. Removing a phase removes its preparation and exercise.
- No scorecard, criteria, weights or overall score: each phase has its own checklist.

## Phase preparation

- Shared by every candidate of the phase: NEVER holds anything derived from one candidate.
- A phase is prepared when it has at least one checklist item and at least one default interviewer; questions and exercise are optional. One shared readiness rule feeds every "da preparare" view (position, "Le mie azioni" of responsible and interviewers). An unprepared phase warns with the link "Prepara la fase", never blocks scheduling.
- Saved whole with an optimistic version: items and interviewers are replaced, not merged.
- Personalized questions belong to one session, come only from that candidate's CV and its gaps, and are editable only while the session is scheduled.

## Phases and sessions

- `ApplicationPhase.status` is derived: every session or feedback change recomputes it in the same transaction; only advance and stop write a final status. Never set it by hand.
- Planning a session at a time when an interviewer has another active session warns (`findInterviewerOverlaps`: who and when, never the candidate), never refuses.
- Session transitions follow the shared transition rule; any other is a `UserError`. Cancel and no-show make the phase plannable again. No working-area action deletes a session.
- Starting a session snapshots its content: one draft feedback per panel member, with the preparation items and personalized questions copied. Later preparation edits never reach a started session.
- While a session is `in_progress`, a panel conductor may add a live question (`addLiveSessionQuestion`, `origin: "live"`): it appends to the session and to every panel member's feedback without altering prepared questions.
- A feedback is one interviewer's record. Its only judgment on the person is the `opinion` ("Andresti avanti con questa persona?": `yes`, `unsure`, `no`): it informs the responsible, never decides or changes a state. It is submitted only after the session ends, with the opinion and, when the phase has an exercise, the exercise outcome, and is then locked for everyone.
- Exercise scoring (`saveExerciseScores`): before submitting feedback, a panel interviewer records per-answer 0–10 points (`exerciseScores`) and a nullable 0–100 total (`exerciseScore`) on their own draft feedback; multiple-choice points derive from correctness.
- Advance (responsible) requires the phase to await a decision: no active session and every feedback of the last completed session submitted. It moves to the next phase, or to the final decision after the last. Stop is allowed at any moment until the last phase is advanced (then the discard is the final decision), needs a reason, cancels the active session and exercise attempt, and closes the application as rejected.
- No email is sent: the session summary, `.ics` and the outcome email draft (`mailto:`) are sent by hand.

## Final decision

- Recorded once per application, by the responsible, only after the last phase is advanced. The outcome must match the engagement type; economic terms are stored for that outcome only. Changing it is an admin correction.

## Exercise attempt

- The token is the candidate's only credential, bound to one session and accepted only while that session is in progress. One exercise attempt per session: "Apri esercizio" reuses it.
- An exercise is taken only live, during the session, through the exercise of the session's phase.
- Expiry is derived, never stored: use the shared exercise-attempt helpers, never compute it by hand. Running out of time completes the attempt with the given answers.
- AI scores one answer at a time, only for a panel member with an unsent feedback and a delivered exercise. The server stores the whole proposal (`exerciseProposals`: score, comment, strengths, weaknesses) in the caller's own feedback; it fills points only where missing and never changes given ones. A proposal arriving after the feedback is sent is dropped.

## Schema and data

- The schema is `prisma/contract.prisma`; every change is a versioned migration committed with its code (`prisma/migrations/README.md`). NEVER `prisma db update`. A rename is `ALTER TABLE … RENAME` (constraints and indexes renamed too, so `pnpm db:verify` passes); a backfill is SQL in the same migration. Table names are plural snake_case through `@@map`. A migration never removes users.
- The seed is for development and demo databases only: the seed resets its own demo rows and upserts the default presets by name, never deleting presets users created. A new entity extends the seed with demo rows.
- One Neon database with `production` and `development` branches; `.env.local` wins over `.env`.
- One R2 bucket holds CVs and codebase question ZIP archives of both environments. Deleting a candidate, replacing a CV or removing an unreferenced archive deletes the file (a failed delete is logged, never blocks). On a `development` branch copied from production this deletes production files.

## Language

- All user-facing text is Italian (UI, toasts, `UserError`, Zod messages, AI content); identifiers and JSON fields stay English.
- UI names: `Exercise` is **Esercizio**, `ExerciseAttempt` **Svolgimento dell'esercizio**, `ExerciseOutcome` **Esito dell'esercizio**, `PhaseSession` **Sessione**, `SessionFeedback` **Riscontri**; **Valutazione** names only an AI `Evaluation`.

## Prohibitions

- NEVER write "quiz", "test" (for the exercise), "kit", "guida colloquio", "scheda", "scorecard", "criteri", "colloquio" or "round" in user-facing text.
- NEVER bypass the service access guards or add ad-hoc role checks outside them.
- NEVER add a decision, a recommendation other than the opinion, or an overall interview score/weight to a feedback, and never aggregate opinions into an outcome.
- NEVER store candidate-derived content in a phase preparation.
- NEVER open an exercise outside a live session, reuse a session's token, or attach a second exercise to a phase (`UserError`).
- NEVER confuse `Preset` with `ReferenceData`.
- NEVER delete a candidate or replace a CV copied from production while on `development`: test with candidates created there.
