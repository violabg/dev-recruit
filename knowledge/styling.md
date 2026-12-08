---
title: "styling"
tier: "PerComponent"
keywords: ["UI","styling","tokens","OKLCH","status colour","components","tailwind"]
intent: "When building or changing UI components or pages: project tokens, presentation maps, page layout rules, flow tracks, navigation per actor and reusable project components (generic shadcn rules come from the shadcn skill)."
editable: true
---
# UI styling conventions

Generic shadcn/Tailwind rules, primitives and icons come from the shadcn skill. Only project rules are here.

## Tokens

- Colours are OKLCH tokens in the shared theme stylesheet (used by the dashboard and the MCP widgets), defined for light and dark and exposed as Tailwind colours. A new colour is a new token there.
- `primary` (brand blue) and `secondary` (brand green) are company colours: NEVER change their values. Blue as text or link uses `primary-ink`.
- Semantic roles: `success` positive, `warning` caution (waiting, unprepared, unsaved), `destructive` errors, deletes, negative outcome. The `stage-*` family colours states of applications, phases and sessions; `track-*` the flow tracks; `section-<key>` the identity hue of a dashboard section.
- Prefer a tint (`bg-success/10 text-success`) over a filled background. Only `primary`, `secondary` and `accent` have a `-foreground`: on a filled `success`/`destructive` use `text-primary-foreground`.
- Titles use `font-display` and `heading`; body text `font-sans`.

## Presentation maps

- Every state → label/colour family is defined once, in its area's module under `lib/presentation/`, which services, the MCP layer and components all import; look there before adding one. NEVER write a local map. Getters fall back to the raw value, muted.
- Names and dates are shown through the shared helpers (`fullName`, the date formats), never built inline.
- The legal reminder is `LegalReminder` with its fixed text, never generated or stored text.

## Page rules

- Every dashboard page starts with `PageHeader` in the header band: title, breadcrumbs, actions, and flow content under the title. Body content sits on card surfaces over the canvas.
- Breadcrumbs only on inner pages, built with the trail helpers: real names, the last step not a link. No back arrow, no "Torna a…".
- One `primary` button per page: the next step. Every other action is `outline`; delete comes last through `DeleteWithConfirm`. In a destructive confirmation dialog the confirm is destructive and the cancel `outline`.
- At most one badge per card or row; a hidden or one-line block replaces an empty card; every warning carries the link that fixes it.
- A sequence is drawn as stations on a line with the flow components (done green, current blue, future grey rail, warning amber), never a separate stepper.
- The application page is a vertical story: triage, one stop per phase, the final decision. Done stops collapse, the current one is open with the primary button, future ones are dashed with their unlock condition. Never tabs.
- The position page shows its path in the header, each phase "pronta" or "da preparare" (warning, with the link that prepares it); its board has a Triage column, one per phase and Chiuse, with one "Tocca a te" marker on a card that waits for the current actor.
- Read-only detail pages use the shared detail blocks; editing is a separate route.
- Every editor shows unsaved changes as a `warning` "Modifiche non salvate".
- All UI text, `aria-label` and screen-reader text are Italian.

## Navigation and sections

- The sidebar is per actor (`NAV_BY_ACTOR`, read through `navGroupsFor`); `SectionMark` derives the section from the URL. A new entry goes into `SECTIONS` and the actor's group, never a shared list; a `SECTIONS` entry with no sidebar entry and no route is deleted. Responsabile and Intervistatore share a "Libreria" group (Esercizi, Preset, Dati di riferimento); a library page also gets a contextual link where its data is used. The sidebar is presentation, never access.
- No `section-applications` token: application pages and the Agenda reuse the candidates hue. The admin area uses the settings hue.

## Reusable components

- `PageHeader`, `DeleteWithConfirm`, the shared skeletons for Suspense fallbacks, `Empty` for empty states, `rhf-inputs` for form fields, sonner `toast` (through `useAction`) for feedback. `MineToggle` filters presentation only.
- An admin list is one `defineAdminList` definition read by the page (`AdminListHeader`, `AdminListTable`) and its fallback (`AdminListFallback`), so the skeleton mirrors the page. The session pages share `SessionPageHeader`.
- List search, filters and reset are the URL filter components over `useUrlParams`; pagination is `UrlPagination`. Every link and redirect takes its URL from `routes`.
- A skeleton that repeats fixed copy of its page renders the same shared component, never a copy of the text.

## Prohibitions

- NEVER use palette classes, hex, arbitrary colours, `text-white`/`text-black`, or `dark:` colour overrides on tokens.
- NEVER build a page title or delete dialog by hand instead of `PageHeader` / `DeleteWithConfirm`.
- NEVER add a candidate status badge or a `section-applications` token.
- NEVER render a criterion, scorecard or weighted score.
