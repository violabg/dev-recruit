---
title: "cache invalidation"
tier: "PerContext"
keywords: ["cache","use cache","cacheTag","invalidate","CacheTags","entityTag","data layer"]
intent: "When adding or changing a cached read in the data layer, any write that must invalidate cache (server action), a delete or a relation's onDelete, or passing server data to client components."
editable: true
---
# Cache tagging and invalidation

Cache Components and Partial Prefetching are on; `"use cache"`, `cacheLife`, `cacheTag`, `updateTag` and `revalidateTag` are documented by the framework. Only this project's rules are here.

## Where caching lives

- `"use cache"` only in the data layer (one module per entity). Pages and components call it and never call Prisma.
- `cacheLife("hours")`, or `cacheLife("minutes")` for short-lived data. No other profile.
- Never in a shared cache: reads that depend on the current user or are live (live session, feedback page, unsubmitted feedbacks, user activity and sessions). The caller of such a read, or of `new Date()`, first does `await io()` from `next/cache`; awaiting only `params`, `searchParams` or `requireViewer()` is not enough: the code also runs while a link is prefetched.
- The current actor is a request value: NEVER read it inside `"use cache"`. Pass it in and filter outside the cached read.
- Server components get the actor from `requireViewer()`: one read per request (`"use cache: private"` on `getIdentity`), no `connection()` before it. The admin area keeps `await connection()` and `requireAdminPage()`, which checks the database.
- A personal read that a menu page shows (action center, correction notices, agenda time) goes in `lib/data/my-actions.ts` with `"use cache: private"`: the server keeps nothing, the rendered page stays in that person's browser for up to 5 minutes and its link opens at once. No `io()` in front of it. Not for live sessions and feedbacks.
- The shell of a detail page is prerendered from cached reads of its entity; what depends on the viewer ("tu", actions, counts) goes in its own `<Suspense>` slot.
- Never `"use cache: remote"`: it is billed by the host.

## Tags

- Build tags only with `CacheTags.*` (collections) and `entityTag.*` (one row) from the cache utils; no literal strings. Never rename an existing tag string.
- A list (any read of many rows, counts and options included) tags the collection of every entity it reads, relations pulled through `include`/`select` included.
- A detail (one row by id) tags the entity tag of every row it depends on and no collection, so a change to another row leaves it cached. An id known only from the row is tagged with a second `cacheTag` after the query. A collection is allowed only where the detail shows all of it, or labels without an id in the result (users to pick, reasons).
- What each entity tag covers: `position` = the position, its phases, preparations and exercises, not its applications; `candidate` = the candidate and everything in their applications (phases, sessions, feedbacks, decision); `exerciseAttempt` and `evaluationExerciseAttempt` change also without the candidate, so a read that shows an attempt tags them.
- A read that finds no application, application phase or session tags its collection: the undo of a correction can bring the row back with the same id.
- A missing tag means stale UI. `tests/lib/data/cache-tags.test.ts` states which details each change expires: a new detail read or plan is added there.

```ts
export async function getThingDetail(id: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(entityTag.thing(id));
  const row = await prisma.thing.findUnique({ where: { id }, include: { owner: true } });
  if (row) cacheTag(entityTag.owner(row.ownerId));
  return row;
}
```

- Child rows without a tag of their own are covered by their parent. `Application` has no tag: lists are covered by the candidates collection, details by the candidate entity tag.

## Invalidation

- Every write calls the matching `invalidate*` helper with the ids it touched, never `updateTag`, `revalidateTag` or `revalidatePath` directly. A write with no fitting helper extends the helpers.
- Each entity has one invalidation plan (its tags); the matching helper applies it with `updateTag`. A change that always touches several entities (application progress, a session change, a feedback change) has a composite plan: use its helper instead of listing the single helpers in each action.
- No paths: `revalidatePath` expires every cached read of a page whatever its tags, which cancels the entity tags. The only exception is the reset of the demo data.
- `updateTag` renders the current page again in the response of the action, uncached reads included, and clears the pages the caller's browser keeps. So a component never calls `router.refresh()` after an action; it is only for a button that reads the server again without writing.
- Only the caller's browser is cleared: other people see a change when their page is read again, within 5 minutes for a personal read.
- Services and the data layer never invalidate; the caller (action) does. Admin actions invalidate what the overridden flow action invalidates.

## Deletes and relations

- A delete of an entity with cascading children passes `deleted: true`, so the helper also expires the collections listed in `CASCADE_ON_DELETE`.
- Adding or changing an `onDelete: Cascade` or `SetNull` relation updates `CASCADE_ON_DELETE` or the parent's helper in the same change: `SetNull` changes child rows too.

## Passing server data to client components

NEVER fetch lists in a client component (`useEffect`, or an action on mount). Fetch in the server tree with a cached data function: markup only → async server component passed as a `ReactNode` prop; the data → un-awaited cached read passed as a promise prop with a `.catch(() => [])` fallback.

## Route handlers

- They exist only for authentication (Microsoft sign-in included), command search (`/api/command-search`), directory search (`/api/directory/users`, never cached) and the three AI streams (assistant, CV triage summary, position description). Every dashboard write is a server action.
- The auth database hooks run inside the auth route handler: they expire users with `revalidateUserCache` (`revalidateTag`), the only helper allowed there.

## Prohibitions

- NEVER delete without `deleted: true`.
- NEVER write to an application without passing its candidate id to the helper.
- NEVER cache an unsubmitted feedback, a live note or a live session read, or read the actor inside `"use cache"`.
- NEVER call a standard helper from a route handler.
