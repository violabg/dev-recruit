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
- The palette is Spindox's: `brand-green` (racing green #00331E: sidebar and brand covers), `primary` (celeste: #197BB8 on light, #2C9CE2 with black text on dark), violet, green and red as secondary colours. NEVER change the values of `brand-green` and `primary`. Celeste as text or link uses `primary-ink`.
- A brand cover (public pages, landing, guide) is a block with `dark bg-brand-green text-foreground`: the same in both themes.
- Dark surfaces (canvas, header band, cards, tables, popovers) are neutral graphite, never green-tinted: racing green belongs to the sidebar and the covers.
- Form fields (input, select, textarea, date, time, number, tags, checkbox) all sit on `bg-field`, lighter than the page in both themes (near white on light, a light veil on dark): never give one another background, `bg-transparent` included.
- Controls side by side have the same height: one button size per group (a header's actions, a form's footer, a row), `icon-sm`/`icon`/`icon-lg` to match `sm`/default/`lg`. Beside a form field (36px) use `lg` or `icon-lg`. Different groups may use different sizes.
- In a dialog the content scrolls while `DialogHeader` and the close button stay in view: put `DialogHeader` first, directly inside `DialogContent`.
- One radius for every field and button: `rounded-md` and `rounded-lg` are the same 4px. `rounded-sm` is for marks inside a control; containers (cards, dialogs) use `rounded-xl`.
- On the sidebar, icons take the bright hues of the `.ink` scope (contrast over 7:1 on the green): a new section hue needs its `.ink` value too.
- The logo is only black or white and never recoloured: use `SpindoxLogo`, `SpindoxSegno` and `BrandLockup` from `components/brand/spindox`, never a copy of the mark. The segno may take a palette colour; it sits above an H1 title.
- Semantic roles: `success` positive, `warning` caution (waiting, unprepared, unsaved), `destructive` errors, deletes, negative outcome. The `stage-*` family colours states of applications, phases and sessions; `track-*` the flow tracks; `section-<key>` the identity hue of a dashboard section.
- Prefer a tint (`bg-success/10 text-success`) over a filled background. Only `primary`, `secondary` and `accent` have a `-foreground`: on a filled `success`/`destructive` use `text-primary-foreground`.
- H1 titles use `font-title` (Libre Caslon Text, regular weight); H2, H3 and numbers `font-display`, body text `font-sans` (both Red Hat Display). Titles take `heading`.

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
- Read-only detail pages use the shared detail blocks; editing is a separate route.
- Every editor shows unsaved changes as a `warning` "Modifiche non salvate".
- All UI text, `aria-label` and screen-reader text are Italian.

## Navigation and sections

- The sidebar is per actor (`NAV_BY_ACTOR`, read through `navGroupsFor`); `SectionMark` derives the section from the URL. A new entry goes into `SECTIONS` and the actor's group, never a shared list; a `SECTIONS` entry with no sidebar entry and no route is deleted. Responsabile's "Libreria" group has Esercizi, Preset and Dati di riferimento; Intervistatore's "Libreria" has Esercizi only; a library page also gets a contextual link where its data is used. The sidebar is presentation, never access.
- No `section-applications` token: application pages and the Agenda reuse the candidates hue. The admin area uses the settings hue.

## Reusable components

- `PageHeader`, `DeleteWithConfirm`, the shared skeletons for Suspense fallbacks, `Empty` for empty states, `rhf-inputs` for form fields, `toast` from `@/components/ui/toast` (via `useAction`) for feedback. `MineToggle` filters presentation only.
- An admin list is one `defineAdminList` definition read by the page (`AdminListHeader`, `AdminListTable`) and its fallback (`AdminListFallback`), so the skeleton mirrors the page. The session pages share `SessionPageHeader`.
- List search, filters and reset are the URL filter components over `useUrlParams`; pagination is `UrlPagination`. Every link and redirect takes its URL from `routes`.
- A skeleton that repeats fixed copy of its page renders the same shared component, never a copy of the text.

## Prohibitions

- NEVER use palette classes, hex, arbitrary colours, `text-white`/`text-black`, or `dark:` colour overrides on tokens.
- NEVER add a candidate status badge.
- NEVER render a criterion, scorecard or weighted score.
