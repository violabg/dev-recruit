---
title: "cache invalidation"
tier: "PerContext"
keywords: ["cache","use cache","cacheTag","invalidate","CacheTags","entityTag","data layer"]
intent: "When adding or changing a cached read in the data layer or any mutation that must invalidate cache (including path templates, position phases and preparations, application phases, sessions, feedbacks, reasons, the final decision and users), or passing server data to client components."
editable: true
---
# Cache tagging and invalidation

Cache Components and Partial Prefetching are on; the framework's `"use cache"`, `cacheLife`, `cacheTag`, `updateTag` and `revalidateTag` are documented elsewhere. Only this project's rules are here.

## Where caching lives

- `"use cache"` only in the data-layer functions (one module per entity). Pages and server components call those functions and never call Prisma.
- Every cached read sets `cacheLife("hours")`, or `cacheLife("minutes")` for short-lived data. No other or custom profiles.
- Uncached on purpose: `getProfile`, `getAssessmentByToken`, the session live read, the feedback page read, `getUsersActivity`, `getUserSessions`. Apply the same choice to any session-dependent or live read.
- The current actor (the user chosen in the header selector) is a request value: NEVER read it inside a `"use cache"` scope. A server component that reads it MUST first await a request value — `await connection()`, or `await searchParams` when it already receives them. With Partial Prefetching, awaiting only `params` known from `generateStaticParams` runs the read during prerender and the route fails with the blocking-route error on `new Date()`.
- The live session page and the feedback page call `await connection()` before resolving the actor. "Le mie azioni" and the Agenda receive the actor and the clock from the caller, outside the cached read.

## Tag vocabulary

Always build tags with the helpers from the cache utils; never write tag strings by hand (no literals, no `:` separator). Collection tags are `CacheTags.*`, entity tags `entityTag.*`, the separator is `-`.

- `CacheTags.PATH_TEMPLATES` (`path-templates`) covers path templates and their phases; `entityTag.pathTemplate(id)` (`path-template-{id}`) keys one template.
- `CacheTags.POSITION_PHASES` covers the phases of a position and their order; `entityTag.positionPhase(id)` keys one phase and everything the phase owns by position (its preparation, its default interviewers).
- `CacheTags.PHASE_PREPARATIONS` covers preparations, their items and default interviewers. A preparation has no id of its own in a read: it is keyed by `entityTag.positionPhase(phaseId)`.
- `CacheTags.QUIZZES` and `QUESTIONS` cover the test of a phase (`Quiz.positionPhaseId`) and its links; `entityTag.quiz(id)` for one quiz.
- `CacheTags.REASONS` (`reasons`) covers the admin list of reasons; `entityTag.reason(id)` (`reason-{id}`) for one row.
- `CacheTags.APPLICATION_PHASES` covers the application's progress through the phases: status, outcome, reason, note, decidedAt. `entityTag.applicationPhase(id)` keys one, and every phase read also carries `entityTag.candidate(candidateId)`.
- `CacheTags.PHASE_SESSIONS` covers sessions, their date and link, and the interviewers of a panel; `entityTag.phaseSession(id)` keys one. Never a tag keyed by application id alone.
- `CacheTags.SESSION_FEEDBACKS` covers feedbacks and their items, submitted only: an unsubmitted feedback and a live note are NEVER in a cached read.
- `CacheTags.CANDIDATES`, `POSITIONS`, `ASSESSMENTS`, `EVALUATIONS`, `PRESETS`, `REFERENCE_DATA`, `USERS` keep their meaning. `ASSESSMENTS` covers the live test of a session; `EVALUATIONS` covers the CV triage summary and the test evaluation.
- `CacheTags.USERS` covers every read whose subject is users (interviewer options, the user list); every change to a user (creation, name, actor, ban, unban) expires it through its invalidation helper. Reads that only join a user's name (responsible, interviewer, feedback author) carry only the tags of the entities they read.
- No tag of their own: preparation items (covered by `phase-preparations`), panel rows and personalized questions (`SessionPreparationItem`, covered by `phase-sessions`), feedback items (covered by `session-feedbacks`), `QuizQuestion` links (`quizzes` + `questions`).
- Admin corrections call the same helpers as the flow action they override.

## Dependency-tag rule

A cached read MUST tag the collection tag of every entity it reads, including every relation pulled in through `include` or `select`, and the entity tag when it targets one row. Mutations invalidate only their own entity, so a missing dependency tag means stale UI.

```ts
export async function getApplicationDetail(id: string) {
  "use cache";
  cacheLife("minutes");
  // reads the candidate, the position, the phases of the application,
  // the sessions and the submitted feedbacks
  cacheTag(
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.PHASE_SESSIONS,
    CacheTags.SESSION_FEEDBACKS,
    entityTag.candidate(candidateId),
    entityTag.position(positionId),
  );
  // ...prisma.application.findUnique({ where: { id }, include: ... })
}
```

- `Application` is an entity, not a join table: stage, triage, practical information and final decision, no tag of its own. Its reads are covered by `candidates` plus the candidate and position entity tags; every write on an application calls `invalidateCandidateCache` with candidate, position(s) and application id(s).
- `ApplicationPhase` is keyed by the application, not by the position phase: `entityTag.applicationPhase` for one row, `entityTag.candidate` for the whole story.
- The counter-intuitive dependencies: the phase list of a position → `position-phases` + `positions` + `entityTag.position`; the preparation of a phase → `phase-preparations`, `position-phases`, `quizzes`, `users` (default interviewers) and `entityTag.positionPhase`; `getApplicationDetail` → every collection it joins plus `entityTag.candidate` and `entityTag.position`, submitted feedbacks only; the feedback page read is uncached and reads the current actor.

## Invalidating mutations

Every mutation calls the matching helper, never `updateTag`, `revalidateTag` or `revalidatePath` directly: the helpers also refresh the dashboard paths. Server actions use the standard helper, route handlers (MCP tools included) the `…InRouteHandler` variant. A helper without a variant gets one before a route handler needs it, same tags and paths, with `revalidateTag(tag, { expire: 0 })`.

| Helper | Non-obvious tags and paths |
|---|---|
| `invalidatePathTemplateCache(templateId?, { deleted? })` | `path-templates`, the template entity tag, `/admin/path-templates` and `/admin` |
| `invalidatePositionCache(positionId?, { deleted? })` | `positions`, positional id, then options; it never expires the position's phases |
| `invalidatePositionPhaseCache(positionId, phaseId?, { deleted? })` | `position-phases`, `phase-preparations`, `positions`, `position-phase-{phaseId}`, `positions-{positionId}`, the position board and `/dashboard` |
| `invalidatePhasePreparationCache(positionId, phaseId)` | `phase-preparations`, `quizzes`, `users`, `position-phase-{phaseId}`, the preparation page, the phase board and `/dashboard` |
| `invalidateCandidateCache({ candidateId?, positionId?, positionIds?, applicationId?, applicationIds?, deleted? })` | `candidates`, candidate and position entity tags; always `/dashboard/candidates`, `/dashboard/applications`, `/dashboard`; per application, candidate and position ids their detail pages. `invalidateCandidateCacheInRouteHandler` takes the same options |
| `invalidateApplicationPhaseCache({ applicationId, candidateId, positionId, applicationPhaseId?, phaseIds? })` | `application-phases`, `candidates`, `positions`, `position-phases`, candidate and position entity tags, application-phase entity tags, the application page, the position board and `/dashboard` |
| `invalidateSessionCache({ sessionId?, applicationPhaseId, applicationId, candidateId, positionId })` | `phase-sessions`, `session-feedbacks`, `applications` paths, the session pages (preparation, live, feedback), the agenda, the application page and `/dashboard` |
| `invalidateSessionFeedbackCache({ sessionId, applicationPhaseId, applicationId })` | `session-feedbacks`, the feedback page, the session page and the application page |
| `invalidateReasonCache(reasonId?, { deleted? })` | `reasons`, the reason entity tag, `/admin/reasons` (and its detail unless deleted), `/admin` and `/dashboard` |
| `invalidateQuizCache({ quizId?, positionId? })` | `quizzes`, `questions`, plus quiz and position entity tags |
| `invalidateQuestionCache({ questionId?, quizId? })` | `questions`; `quizId` also expires the quiz; a favorite toggle needs nothing |
| `invalidateAssessmentCache({ assessmentId?, quizId?, deleted? })` | `assessments`, the assessment entity tag, the session page, the candidate page and `/dashboard` |
| `invalidateEvaluationCache({ evaluationId?, assessmentId?, candidateId? })` | `evaluations`; `…InRouteHandler` variant for route handlers |

- `invalidatePresetCache(presetId?)` expires `presets` (pass the id whenever there is one), `invalidateReferenceDataCache(category?)` expires `reference-data`, `invalidateProfileCache()` refreshes the profile paths, `invalidateUserCache(userId?)` expires `users` and refreshes `/admin/users`, the user's detail and `/admin`.
- Every session, feedback, application-phase, advance/stop and final-decision action calls `invalidateSessionCache` and/or `invalidateApplicationPhaseCache` and `invalidateCandidateCache` with every id it touched: the board, the story, the agenda and `/dashboard` all read them.
- A preparation save calls `invalidatePhasePreparationCache`; it never expires the sessions of the phase, because a session reads the preparation live.
- `deletePositionAction` calls `invalidatePositionCache(id, { deleted: true })`, then the phase, preparation, application-phase, session and feedback collections through `CASCADE_ON_DELETE`.

## Deletes and database cascades

A delete (including `deleteMany`) of a Position, Quiz, Candidate, Assessment or PhaseSession MUST pass `deleted: true`, so the helper also expires the collections the database removed by cascade: position → quizzes, assessments, evaluations, candidates, position-phases, phase-preparations, application-phases, phase-sessions, session-feedbacks; quiz → assessments, evaluations; candidate → assessments, evaluations, application-phases, phase-sessions, session-feedbacks; assessment → evaluations; phase session → assessments, session-feedbacks. When an `onDelete: Cascade` relation is added or changed in the schema, update `CASCADE_ON_DELETE` in the same change.

## Passing server data to client components

NEVER fetch lists in a client component (`useEffect`, or an action on mount). Fetch in the server tree with a cached data function and hand down: markup only → async server component passed as a `ReactNode` prop; the data itself → un-awaited cached read passed as a promise prop, with a `.catch(() => [])` fallback.

## API routes

Route handlers exist only for: the auth library catch-all (OAuth endpoints included), the OAuth metadata routes, the MCP endpoint, the email verification confirm, the CV triage summary stream and the position description stream. Every dashboard write is a server action, and no other route handler exists for phases, preparations, sessions, feedbacks, reasons or the final decision (MCP tools reach them through the MCP endpoint).

## Prohibitions

- NEVER redirect from the email verification route to a caller-supplied URL without the same-origin check.
- NEVER delete without `deleted: true`, or pass only the added position ids when a candidate's positions change: a removed position also changes the cache.
- NEVER write to an application without its id and its candidate and position ids (stale board and story).
- NEVER cache an unsubmitted feedback, a live note or a live session read.
- NEVER tag a session by the application id alone, or a preparation by the phase title.
- NEVER read the selected actor inside a `"use cache"` scope.

## Aperto

- The exact tag strings of the collections not yet in the code (position phases, preparations, application phases, sessions, feedbacks): they follow the naming above.
- What a position or application row does when the `PathTemplate` or `Reason` it cites is deleted (`SetNull` or `Restrict`), and the matching `CASCADE_ON_DELETE` entries. Today `PathTemplatePhase` is deleted with its template by cascade and `Reason` has no relation.
- Whether a `PositionPhase` edit must also expire `positions` and the templates that contain it.
- Whether `Application` gets an entity tag of its own.
- Whether `InterviewProposal` survives as a session scheduling proposal, and with which tag and helper.
- The `cacheLife` profile of each new read (boards and "Le mie azioni" are `minutes` today, entity pages `hours`).
- Whether the live test page needs a session-scoped tag.
