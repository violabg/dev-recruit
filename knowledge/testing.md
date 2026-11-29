---
title: "testing"
tier: "PerContext"
keywords: ["test","vitest","mock","setup"]
intent: "When writing or changing tests: layout, global setup and mocks, and what service, action, data-layer, MCP tool and AI tests assert."
editable: true
---
# Testing conventions

Vitest is the runner; its API is in the official docs. Only this project's conventions are here.

## Layout and run

- Tests live in the top-level `tests/` tree mirroring the source tree, named `.test.ts` (`.test.tsx` for components).
- The Vitest config and setup file are the authority on environment, aliases and global mocks: read them before assuming a mock exists.
- Validate with `pnpm lint && pnpm test:run && pnpm build`. No coverage threshold.
- Only question fixtures have shared factories (`@/tests/mocks`); build every other entity inline.

## Global setup

- The setup mocks `next/cache`, `next/headers`, the Prisma client (main delegates) and the auth guards. It resets every mock after each test, default implementations included: re-arm in your own `beforeEach` what the test relies on (`requireUser`, `requireAdmin`, `$transaction`).
- A model the global Prisma mock lacks needs a file-level `vi.mock("@/lib/prisma", …)` factory.
- The logger prints nothing; mock it only to assert on it.

## What each layer asserts

- Services own the domain rules, so rules are tested there. Services throw: assert with `rejects.toThrow` or `rejects.toMatchObject({ code })`. A service taking `tx` gets a hand-built transaction of `vi.fn()` delegates, including those it must NOT touch, to assert they were not called.
- Action tests mock the service and assert parsing, delegation with the actor, the invalidation helper call and the returned result (`{ success: false, error }`). Mock `next/navigation` when the action redirects.
- Data-layer tests provide read delegates only.
- MCP tool tests mock services and data layer and assert the returned invalidation requests; the tool wrapper has its own tests.
- AI: mock `generateStructured` in service and action tests. A test reaching `generateStructured` mocks `ai` keeping the real exports (`importOriginal`), because strict mode uses them. Every AI output schema is in the strict-schema test list. Pass a zero retry delay.
- Time: no fake timers; time-dependent rules take a `now` argument; build dates relative to `Date.now()`.
- Network: stub `fetch`; never call a real database, network or AI provider.

## Prohibitions

- NEVER expect an action to throw: actions return `{ success: false }`.
- NEVER assert invalidation through `next/cache` instead of the cache helper.
- NEVER place tests next to source files.
- NEVER invent a `mockUser`/`mockPosition`-style factory.
- NEVER rebuild `$transaction` in a data-layer test, or give Prisma delegates to a service test that should receive a hand-built `tx`.
