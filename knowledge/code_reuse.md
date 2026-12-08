---
title: "code reuse"
tier: "MustHave"
keywords: ["reuse","duplication","helper","shared module","single source of truth","refactor","DRY"]
intent: "Always: one home per concept, extracting on the second occurrence, layering of shared modules, and where the shared helpers (services, data, invalidation, routes, presentation, dates, client action and URL hooks) live."
editable: true
---
# Code reuse and duplication

Every concept the app repeats has one home. Code that writes a concept a second time is a defect, even when the copy is small and correct today: copies drift.

## Core rules

- **Search before writing.** Before adding a helper, map, constant, type, query or component, look for the existing one (`CONTEXT.md` lists where each kind lives). Extending it beats writing a neighbour.
- **One source of truth per concept.** A label, a URL, a format, a message, a rule, a query shape or a cache plan is defined once and imported everywhere. Never re-type a value that already exists, even as a "local" copy or alias.
- **Extract on the second occurrence.** The second time the same logic, markup or text appears, move it to a shared module and make both callers use it. Do not wait for the third.
- **Share the definition, not the output.** When two places must agree (a page and its skeleton, a form and its schema, a server write and its invalidation), both read one definition; neither copies the other's literals.
- **The shared piece lives at the lowest layer that needs it.** Domain rules in services, reads in the data layer, plain data (labels, routes, formats) in `lib`, markup in `components`. `lib` never imports from `components` or `app`; a service never imports from actions or `next/*`.
- **Generalise only what is truly the same.** Two things that look alike but change for different reasons stay separate; a shared helper with flags for every caller is worse than two clear functions.
- **A shared helper owns its whole concern.** Callers do not post-process its result or work around it; a missing case is added to the helper.
- **Refactor duplication you touch.** When a change meets an existing copy of the concept it works on, it consolidates it in the same change.
- **Delete what nothing uses.** No dead aliases, re-exports kept "for compatibility", unused dependencies or unreferenced files.

## Where the shared pieces live

- Domain rules, lookups and writes: `lib/services/` (actions and MCP tools stay thin shells). A "load it or refuse" uses `findOrThrow`; the application loaders live in the applications service.
- Cached reads and paging: `lib/data/` and its pagination helpers.
- Cache invalidation: the plans and composite helpers of the cache utils.
- Page URLs: `lib/routes.ts`, typed as `Route`; never a hand-written path or an `as never` cast.
- Labels, options, badge tints and names: `lib/presentation/`.
- Displayed dates: `lib/utils/dates.ts`.
- Client calls to server actions: `useAction`. List state in the URL: `useUrlParams` and the URL filter components.
- Repeated page structures (admin lists, session pages, skeletons) have a shared component or definition: reuse it before building a page by hand.

## Prohibitions

- NEVER copy a label map, URL, date format, error message or query into a second file.
- NEVER handle a server action result by hand in a component (`useTransition` + `toast` + result checks): use `useAction`.
- NEVER import from `components/` or `app/` in `lib/`.
- NEVER keep two names for one value (an alias "for the board", a local wrapper around a shared helper).
