---
title: "server actions"
tier: "MustHave"
keywords: ["server action","runAction","UserError","ActionResult","requireUser","form","react-hook-form"]
intent: "Always: shape and error contract of every server action, the session and the current actor under the POC flag (header selector), public candidate-facing actions, the admin-only guard of the admin area, position, phase, preparation, session, feedback and final decision actions, and how client forms call actions."
editable: true
---
# Server actions and forms

## Action shape

```ts
export async function updatePositionAction(id: string, values: PositionFormData) {
  return runAction("updatePositionAction", async () => {
    await requireUser();                              // the current actor, first unless candidate-facing
    const payload = positionFormSchema.parse(values);  // shared schema, never inline
    // prisma
    invalidatePositionCache(id);
    redirect(`/dashboard/positions/${id}`);            // or: return { positionId: id }
  });
}
```

- Every exported action wraps its whole body in `runAction(operationName, body)`; `operationName` is the action's own name.
- Order: `requireUser()` → `schema.parse(input)` → Prisma → `invalidate*Cache` → return data or `redirect()`.
- The result is `{ success: true, ...data }`; returning nothing gives `{ success: true }`.
- `runAction` and `UserError` come from the `run-action` module of the actions layer (not a `"use server"` module).

## Error contract

A failure never escapes as a throw: `runAction` turns anything thrown into `{ success: false, error }`.

| Thrown inside the body | `error` returned |
|---|---|
| `UserError("…")` | its message, as written |
| `ZodError` | the first issue's message |
| `QuizSystemError` | fixed Italian text per `QuizErrorCode` (own message never shown) |
| `AIGenerationError` | `describeAIError()` text (rate limit / timeout / unavailable) |
| `Error("UNAUTHENTICATED")` from `requireUser()` | "Sessione scaduta. Accedi di nuovo per continuare." |
| anything else | logged, then `GENERIC_ERROR` ("Si è verificato un errore. Riprova.") in every environment |

- Expected failure → `throw new UserError` with an Italian message; it is the only way to send a custom message. A schema `.refine()` message reaches the client through the same contract.
- New code uses `UserError` or `schema.parse`, never `QuizSystemError`. Domain services may throw `UserError`; the action lets it propagate.
- `redirect()` and `notFound()` pass through `runAction` unchanged: call them at the top level of the body, after invalidation, never inside `try/catch`. A redirecting action resolves to nothing on success, so callers check `if (result && !result.success) toast.error(errorMessage(result.error))` and never `unwrap()` it.
- Redirecting actions: `deletePositionAction`, `createPositionAction`, `updatePositionAction`, `deleteQuizAction`, `deleteCandidateAction`, `deletePresetAction`, and the preparation and session creation actions (each redirects to the page it opened).

## Authentication, actor and public actions

- A session is always required. `requireUser()` returns the `CurrentUser` (`id`, `name`, `email`, `actor`, …) of `getCurrentUser()`: the session user, or under `POC_MODE=true` the user the header selector picked (`dr-poc-user` cookie, resolved by `resolvePocUser`, falling back to the signed-in user). Actions never read the cookie themselves.
- `requireUser()` throws `Error("UNAUTHENTICATED")` only without a session, never redirects. The request proxy protects page visits only, in both modes; every non-public action and every route handler MUST call `requireUser()` itself, except the MCP endpoint and the OAuth endpoints.
- `getViewerId()` is the current user's id for arranging a view only, never to authorize; it is uncached, so a component that reads it awaits a request value first.
- Exactly three checks, each right after `requireUser()` (or `requireAdmin()`) and before any write:
  1. admin area: its actions call `requireAdmin()` before parsing input (non-admin → `UserError`); its pages call `requireAdminPage()` (non-admin → not-found);
  2. feedback write and submit: the current user must be an interviewer of the session ("Non partecipi a questa sessione");
  3. triage, advance/stop and final decision: the current user must be the responsible of the position (`Position.ownerId`) ("Solo il responsabile della posizione può decidere").
  Every other action applies no actor, role or ownership check. Admin-area actions bypass the flow's state rules (domain model, "Admin corrections").
- MCP tools authenticate with the OAuth bearer token and check its scope, then call the same services as the actions with the token user. A tool never calls a server action (cookie session, `redirect()`, `updateTag`).
- Exactly six actions are public on purpose and skip `requireUser()`:

| Action | Credential |
|---|---|
| `startAssessmentAction(token)`, `submitAnswerAction(token, questionId, answer)`, `completeAssessmentAction(token)` | the token of the live test; valid only while its `PhaseSession` is live |
| `transcribeAudioAction(formData)` | token of the live test in the form data; the assessment must still `acceptsAnswers()` |
| `applyAsCandidateAction(formData)` | none (public application, `createdBy: null`) |
| `fetchPositionDataAction(positionId)` | none; returns `position: null` for a missing and for a non-`open` position |

- The interviewer's dictation of notes and feedbacks is a dashboard action, never public: it calls `requireUser()`, takes the audio as `FormData`, applies the same `MAX_AUDIO_BYTES` limit and returns the text only; the client puts it in the field being dictated, editable before save.

## Expected failures by action

Every expected failure is a `UserError`. The non-obvious ones:

- A missing resource and a refused state often share one message: scheduling gives "Candidatura non trovata o chiusa" for a missing application and for a closed one; session state refusals are "Operazione non consentita nello stato attuale della sessione"; a submitted feedback refuses any change with "I riscontri sono già stati inviati".
- Session: a start and an end are only from their states; cancel and no-show only from `scheduled`; reschedule only from `scheduled`; planning is refused while the application phase already has an active session ("La fase ha già una sessione attiva"); "Uno o più intervistatori non sono utenti dell'app"; "Durata minima 10 minuti", "Durata massima 480 minuti".
- Feedback: only an interviewer of the session writes it ("Non partecipi a questa sessione"); submission only on a completed session; the feedback is saved as a draft until then.
- Personalized questions: editable only while the session is `scheduled`.
- Advance/stop: only the responsible of the position; "La fase non ha ancora tutti i riscontri" when advancing before every feedback of the active session is submitted; a stop is accepted at any moment, and without a reason it is refused by the schema, with its Italian message.
- Preparation: a version conflict, a malformed item list and a phase of another position are refused by the shared schema or by a `UserError` naming the field.
- Final decision: only the responsible of the position; refused before the last phase is advanced ("La candidatura non ha concluso tutte le fasi"); refused on an already decided application ("Decisione già registrata: correggila dall'area admin"); invalid outcome refused; an internal outcome on an external position (and vice versa) refused.
- `recordApplicationDecisionAction({ applicationId, outcome, reasonId?, note?, salary?, contractType?, dailyRate?, durationMonths? })`: the economic fields depend on the engagement type; the action returns `{ stage }` and does not redirect (the client calls `router.refresh()`).
- The generation actions (description, quiz, question, phase preparation) are read-only and return a proposal; their AI errors reach the client through `describeAIError`.

## Inputs and reads

- Validate every input with a shared schema (`schema.parse`); never define a schema inline in an action or component.
- Inputs are typed values (an object or ids). `FormData` only when a file is uploaded (resume, audio), rebuilt into an object and parsed.
- Page reads live in the cached data layer, never in actions. A read action is acceptable only for data a client component loads on demand after a user event.
- Every action that writes MUST call the matching `invalidate*Cache` helper before returning or redirecting.

## Client forms

- `useForm` with `zodResolver(schema)` from the shared schemas; fields from the `rhf-inputs` wrappers with `control` and `name`; raw `Controller` only for `LLMModelSelect` and `CodeEditor`.
- Submit inside `startTransition` from `useTransition`; feedback through `toast` from sonner; navigate with `router.push` or let the action redirect. Client error text comes from `errorMessage(error)`.
- When schema defaults make input differ from output, type `useForm<z.input<typeof schema>, unknown, Output>` (preparation, feedback and practical-information editors, whose optional fields are filled on output). Use `values`, not `defaultValues`, so the form follows server data after a save and new rows are not created twice, and pass `keyName: "fieldKey"` to `useFieldArray`.
- The scheduling form keeps `datetime-local` as a local string and converts it with the browser offset in a resolver (`withLocalScheduledAt`) before validation.

## Logging

- Use the logger service (`logger`, or scoped `aiLogger`, `dbLogger`, `authLogger`, `storageLogger`) with a context object. NEVER call `console.*`.

## Prohibitions

- NEVER `throw new Error("…")` for an expected failure (the user sees the generic text), and never an English `UserError` or Zod message.
- NEVER return a hand-built `{ success, … }` object instead of `runAction`.
- NEVER omit `requireUser()` because "the page is protected", or parse input or touch the database before it.
- NEVER gate an action on role, ownership or the current actor beyond the three checks of "Authentication, actor and public actions". An MCP scope check limits the token, it is not a role gate.
- NEVER write a decision, a recommendation or a score through a feedback action.

## Aperto

- The action names and the messages of the step 3 position, phase and preparation writes.
