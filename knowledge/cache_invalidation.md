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
- Dependency-tag rule: a cached read tags the collection of every entity it reads, relations pulled through `include`/`select` included, plus the entity tag of its target. An entity id known only from the row is tagged with a second `cacheTag` after the query. Mutations expire only their own entities, so a missing tag means stale UI.

```ts
export async function getThingDetail(id: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.THINGS, CacheTags.OWNERS, entityTag.thing(id));
  const row = await prisma.thing.findUnique({ where: { id }, include: { owner: true } });
  if (row) cacheTag(entityTag.owner(row.ownerId));
  return row;
}
```

- Child rows without a tag of their own are covered by their parent's collection. `Application` has no tag: it is covered by the candidates collection plus the candidate and position entity tags.

## Invalidation

- Every write calls the matching `invalidate*Cache` helper with every id it touched, never `updateTag`, `revalidateTag` or `revalidatePath` directly: the helpers also refresh the dashboard paths, built from `routes`. A write with no fitting helper extends the helpers.
- Each entity has one invalidation plan (its tags and paths); the matching helper applies it. A change that always touches several entities (application progress, a session change, a feedback change) has a composite helper that merges their plans: use it instead of listing the single helpers in each action.
- Server actions use the standard helper (`updateTag`, read-your-own-writes).
- Services and the data layer never invalidate; the caller (action) does. Admin actions invalidate what the overridden flow action invalidates.
- A page with uncached, untagged data is refreshed by path only.

## Deletes and relations

- A delete of an entity with cascading children passes `deleted: true`, so the helper also expires the collections listed in `CASCADE_ON_DELETE`.
- Adding or changing an `onDelete: Cascade` or `SetNull` relation updates `CASCADE_ON_DELETE` or the parent's helper in the same change: `SetNull` changes child rows too.
- When an application's positions change, pass the removed positions as well as the added ones.

## Passing server data to client components

NEVER fetch lists in a client component (`useEffect`, or an action on mount). Fetch in the server tree with a cached data function: markup only → async server component passed as a `ReactNode` prop; the data → un-awaited cached read passed as a promise prop with a `.catch(() => [])` fallback.

## Route handlers

- They exist only for authentication, email confirmation, command search (`/api/command-search`) and the three AI streams (assistant, CV triage summary, position description). Every dashboard write is a server action.
- The email confirmation route redirects only to a same-origin URL.

## Prohibitions

- NEVER delete without `deleted: true`.
- NEVER write to an application without its id and its candidate and position ids.
- NEVER cache an unsubmitted feedback, a live note or a live session read, or read the actor inside `"use cache"`.
- NEVER call a standard helper from a route handler.
