---
title: "styling"
tier: "PerComponent"
keywords: ["UI","styling","tokens","OKLCH","status colour","components","tailwind"]
intent: "When building or changing UI components or pages: project tokens, presentation maps, page layout rules, flow tracks, navigation per actor and reusable project components (UI primitives are covered by the ui_sdk knowledge and skill)."
editable: true
---
# UI styling conventions

UI primitives come from `@ui-sdk/react` wrapped in `components/ui/` (see the `ui_sdk` knowledge and `ui-sdk` skill). Only project styling, layout and navigation rules are here.

## Tokens

- Colours are OKLCH tokens in the shared theme stylesheet, defined for light and dark and exposed as Tailwind colours. A new colour is a new token there.
- Spindox palette: `brand-green` (sidebar and brand covers) and `primary` (celeste). NEVER change their values. Celeste as text or link uses `primary-ink`.
- A brand cover (public pages, landing, guide) is a `dark bg-brand-green text-foreground` block in both themes. Apart from covers and sidebar, dark surfaces are neutral graphite, never green-tinted.
- Every form field sits on `bg-field`, lighter than the page in both themes: never another background.
- Controls side by side have the same height: one button size per group, `icon-sm`/`icon`/`icon-lg` matching `sm`/default/`lg`; beside a form field `lg` or `icon-lg`.
- `DialogHeader` goes first, directly inside `DialogContent`: it stays in view while the content scrolls.
- Radius: `rounded-md` for fields and buttons, `rounded-xl` for containers (cards, dialogs), `rounded-sm` for marks inside a control.
- A new section hue also needs its brighter value in the `.ink` scope (sidebar icons).
- Brand marks come only from `SpindoxLogo`, `SpindoxSegno` and `BrandLockup`. The logo is black or white, never recoloured; the segno may take a palette colour.
- Semantic roles: `success` positive, `warning` caution (waiting, unprepared, unsaved), `destructive` errors, deletes, negative outcome. The `stage-*` family colours states of applications, phases and sessions; `track-*` the flow tracks; `section-<key>` the identity hue of a dashboard section.
- Prefer a tint (`bg-success/10 text-success`) over a filled background. Only `primary`, `secondary` and `accent` have a `-foreground`: on a filled `success`/`destructive` use `text-primary-foreground`.
- Page titles, and section titles of the landing and the guide, use `font-title` at regular weight; other headings and numbers `font-display`, body text `font-sans`. Titles take `heading`.

## Presentation maps

- Every state → label/colour family is defined once, in its area's module under `lib/presentation/`, which services and components all import; look there before adding one. NEVER write a local map. Getters fall back to the raw value, muted.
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
- What a page shows opens to read, never as inputs. Entities (candidate, position, exercise, preset) use the shared detail blocks and are edited on their own route; the phase preparation is edited in place, with one "Modifica" for all of it.
- `StatusLine` says where a page stands and what to do about it: the state first, then at most one primary button. Its skeleton is `StatusLineSkeleton`.
- Every editor shows unsaved changes as a `warning` "Modifiche non salvate"; feedback and exercise points save by themselves (`useFeedbackAutosave`) and show `SaveStatus` instead.
- All UI text, `aria-label` and screen-reader text are Italian.

## Navigation and sections

- The sidebar is per actor (`NAV_BY_ACTOR`, read through `navGroupsFor`); `SectionMark` derives the section from the URL. A new entry goes into `SECTIONS` and the actor's group, never a shared list; a `SECTIONS` entry with no sidebar entry and no route is deleted. Responsabile's "Libreria" group has Esercizi, Preset and Dati di riferimento; Intervistatore's "Libreria" has Esercizi only; a library page also gets a contextual link where its data is used. The sidebar is presentation, never access.
- No `section-applications` token: application pages and the Agenda reuse the candidates hue. The admin area uses the settings hue.

## Reusable components

- `PageHeader`, `DeleteWithConfirm`, the shared skeletons for Suspense fallbacks, `Empty` for empty states, `rhf-inputs` for form fields, `toast` from `@/components/ui/toast` (via `useAction`) for feedback. `MineToggle` filters presentation only.
- An admin list is one `defineAdminList` definition read by the page (`AdminListHeader`, `AdminListTable`) and its fallback (`AdminListFallback`), so the skeleton mirrors the page. The session pages share `SessionPageHeader`.
- List search, filters and reset are the URL filter components over `useUrlParams`; pagination is `UrlPagination`. Every link and redirect takes its URL from `routes`.
- A skeleton that repeats fixed copy of its page renders the same shared component, never a copy of the text.
- `/storyboard` (development only, never linked from the app) shows every `components/ui/` component. A new component, variant, size or state is added to its group in `components/storyboard/stories/` in the same change, with made-up data and no server action; check visual changes there in both themes and on every surface.

## Prohibitions

- NEVER use palette classes, hex, arbitrary colours, `text-white`/`text-black`, or `dark:` colour overrides on tokens.
- NEVER add a candidate status badge.
- NEVER render a criterion, scorecard or weighted score.
