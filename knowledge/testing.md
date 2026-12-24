---
title: "testing"
tier: "PerContext"
keywords: ["test","vitest","mock","setup","playwright","e2e"]
intent: "When writing or changing tests: layout, global setup and mocks, and what service, action, data-layer and AI tests assert."
editable: true
---
# Testing conventions

Vitest is the runner; its API is in the official docs. Only this project's conventions are here.

## Layout and run

- Tests live in the top-level `tests/` tree mirroring the source tree, named `.test.ts` (`.test.tsx` for components).
- The Vitest config and setup file are the authority on environment, aliases and global mocks: read them before assuming a mock exists.
- Validate with `pnpm lint && pnpm test:run && pnpm build`. No coverage threshold.
- Only question fixtures have shared factories (`@/tests/mocks`); build every other entity inline.
- Oracle tests (`*.oracle.test.ts(x)`) follow the `Oracle tests` block of `AGENTS.md`: run them only through the `oracle-gaps` gap check, never Vitest alone; a database-backed oracle uses the in-memory Prisma of `tests/mocks/memory-prisma.ts`, never the global database mock.

## Global setup

- The setup mocks `next/cache`, `next/headers`, the database client `@/lib/db` (main delegates, through `tests/mocks/memory-db.ts`) and the auth guards. It resets every mock after each test, default implementations included: re-arm in your own `beforeEach` what the test relies on (`requireUser`, `requireAdmin`, `$transaction`).
- A model the global mock lacks needs a file-level `vi.mock("@/lib/db", …)` factory built with `databaseOver(delegates)`.
- The logger prints nothing; mock it only to assert on it.

## What each layer asserts

- Services own the domain rules, so rules are tested there. Services throw: assert with `rejects.toThrow` or `rejects.toMatchObject({ code })`. A service taking `tx` gets a hand-built transaction of `vi.fn()` delegates, including those it must NOT touch, to assert they were not called.
- Action tests mock the service and assert parsing, delegation with the actor, the invalidation helper call and the returned result (`{ success: false, error }`). Mock `next/navigation` when the action redirects.
- Data-layer tests provide read delegates only.
- AI: mock `generateStructured` in service and action tests. A test reaching `generateStructured` mocks `ai` keeping the real exports (`importOriginal`), because strict mode uses them. Pass a zero retry delay.
- Time: no fake timers, except an oracle driver that sets the clock of its history (`toFake: ["Date"]`); time-dependent rules take a `now` argument; build dates relative to `Date.now()`.
- Network (Vitest): stub `fetch`; never call a real database, network or AI provider.

## End-to-end tests

- `e2e/*.e2e.ts` run in Playwright, apart from Vitest: `pnpm test:e2e` builds the app with the testing API of `instant()`, serves it on port 3111 and opens it in the installed Chrome.
- They need a signed-in session: `pnpm test:e2e:login`, with `pnpm dev` running, opens a browser where a person signs in, and saves it in `e2e/.auth` (git-ignored). It lasts 7 days, and a use after the first day renews it only in that run's browser: repeat the sign-in when the tests land on the login page.
- They run on the configured database: only open pages, NEVER submit a form or call an action.
- They prove that the five main pages open at once: what shows inside `instant()` is what comes before the server answers. Assert there the title or the fixed frame, and on a direct load also that a skeleton is still visible, otherwise nothing was paused.
- Take the ids from the lists on screen, never from known rows.
- Run them after a change to the `<Suspense>` boundaries, the caching or the prefetching of those pages. They are not part of the standard validation.

## Prohibitions

- NEVER expect an action to throw: actions return `{ success: false }`.
- NEVER assert invalidation through `next/cache` instead of the cache helper.
- NEVER place tests next to source files.
- NEVER invent a `mockUser`/`mockPosition`-style factory.
- NEVER rebuild `$transaction` in a data-layer test, or give Prisma delegates to a service test that should receive a hand-built `tx`.
