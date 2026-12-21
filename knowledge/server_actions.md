---
title: "server actions"
tier: "MustHave"
keywords: ["server action","runAction","UserError","ActionResult","requireUser","form","react-hook-form"]
intent: "Always: layering of server actions over shared domain services, action shape and error contract, authentication and public actions, inputs, client forms and logging."
editable: true
---
# Server actions and forms

## Layers

- Server actions delegate domain operations to services.
- Domain rules (state guards, domain model access guards, account state) live in services. A service receives an explicit `Actor`, throws `UserError`, and never reads the session, cookies or `next/*`.
- Page reads come from the cached data layer, never from actions. A read action is acceptable only for data a client loads after a user event.
- An action holds no Prisma query of its own beyond a transaction boundary or the ids an invalidation needs: lookups, guards and writes are service functions.

## Action shape

```ts
export async function doThingAction(input: ThingInput) {
  return runAction("doThingAction", async () => {
    const user = await requireUser();                     // requireAdmin() in the admin area
    const payload = thingSchema.parse(input);             // shared schema
    const row = await doThing(toActor(user), payload);    // the service owns the rules
    invalidateThingCache(/* every id touched */);
    return { id: row.id };                                // or redirect() at top level
  });
}
```

- Every exported action wraps its whole body in `runAction(ownName, body)`; the result is `{ success: true, ...data }`.
- Order: authenticate → parse → service → invalidate → return or redirect.

## Error contract

- Nothing escapes as a throw: `runAction` turns it into `{ success: false, error }`.
- An expected failure is `throw new UserError("…")` with an Italian message: the only way to show custom text. A `ZodError` shows its first issue; AI errors show the `describeAIError` text; a missing session shows the session-expired text; anything else is logged and shows the generic text.
- `redirect()` and `notFound()` go at the top level of the body, after invalidation, never inside `try/catch`, with the URL from `routes`. A redirecting action resolves to nothing on success.

## Authentication

- Every action calls `requireUser()` first; admin-area actions call `requireAdmin()` before parsing. The only exceptions are the candidate-facing public actions, authenticated by the exercise attempt token or by nothing (the public application). A new public action is a deliberate exception.
- POC controls (selector, demo), directory provisioning and user deletion call `requireSignedInAdmin()`: the real signed-in administrator, never the selected user.
- Route handlers are outside the login proxy: each authenticates itself with `requireUser()` for session-protected requests.
- `requireViewer()` is for server components: it closes the page without a user and arranges the view, never authorizes a write.

## Inputs

- Validate every input with a shared schema; never define a schema inline in an action, hook or component.
- Inputs are typed values; `FormData` only for file uploads (CV, audio, codebase archive), rebuilt into an object and parsed.
- Every write calls the matching cache invalidation helper before returning or redirecting.

## Client forms

- Every client call to a server action goes through `useAction`: it owns the pending state, the success and error toasts, the action's own error message, and hands a redirect back to Next. Components never combine `useTransition`, `toast` and result checks by hand; a stream or `fetch` flow is the only exception.
- `useForm` with `zodResolver` on the shared schema; fields from the `rhf-inputs` wrappers; submit through `useAction`.
- When schema defaults make input differ from output, type `useForm<z.input<typeof schema>, unknown, Output>`.
- Use `values` (not `defaultValues`) on edit forms so the form follows server data after a save; give `useFieldArray` a `keyName` other than `id` when rows carry `dbId`.
- `datetime-local` stays a local string and is converted with the browser offset before validation.

## Logging

- Application code uses the logger service with a context object; NEVER `console.*` directly.

## Prohibitions

- NEVER `throw new Error("…")` for an expected failure, or write an English `UserError` or Zod message.
- NEVER return a hand-built `{ success, … }` instead of `runAction`, or handle an action result by hand in a component instead of `useAction`.
- NEVER skip `requireUser()` because "the page is protected", or parse input or touch the database before it.
- NEVER put a domain rule or access guard only in an action instead of its service.
- NEVER write an interview decision, recommendation or overall score through a feedback action (exercise scores go through `saveExerciseScores`).
