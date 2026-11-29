---
title: "styling"
tier: "PerComponent"
keywords: ["UI","styling","tokens","OKLCH","status colour","components","tailwind"]
intent: "When building or changing UI components or pages (project tokens and reusable project components, including position path, phase preparation, application phase, session, feedback, triage and final decision presentation; generic shadcn rules come from the shadcn skill)."
editable: true
---
# UI styling conventions

Generic shadcn/Tailwind rules, the project's shadcn style, primitives and icons come from the shadcn skill. Only project-specific additions are here.

## Tokens

All colours are OKLCH custom properties redefined for dark mode and exposed as Tailwind colours (`bg-<token>`, `text-<token>`, `border-<token>`, with opacity such as `bg-success/10`).

- `primary` is the brand blue and `secondary` the brand green (soft surface): NEVER change their values. `heading` colours page and section titles (`PAGE_TITLE_CLASS`).
- `success` = positive feedback, positive test outcome; `warning` = caution (waiting, unprepared phase, unsaved changes); `destructive` = errors, delete actions, negative test outcome, required asterisk.
- `stage-pending`, `stage-progress`, `stage-done`, `stage-cancelled`, `stage-expired` serve the test states (including derived `expired`), the session statuses, the application stages and the phase statuses; `section-<key>` is the identity hue of each dashboard section (sidebar icon, page-title rule).
- New colours are OKLCH tokens in the global stylesheet (light and dark), never palette classes, hex or arbitrary values.
- Prefer a tint (`bg-success/10 text-success`) over a filled background. Only `primary`, `secondary` and `accent` have a `-foreground` companion: on `bg-success`/`bg-destructive` use `text-primary-foreground`, never `text-white`/`text-black`.
- There is no `section-applications` token: the application pages and the Agenda ("Agenda", `CalendarDays`, main group after Candidati) reuse the candidates hue; the "Le mie azioni" entry uses `primary`.

## Status, score and label maps

Each family has exactly one presentation module. NEVER write a local state → colour or label map.

- Application stage → `APPLICATION_STAGE_PRESENTATION` via `getApplicationStagePresentation`, `stage-*` tokens: `triage` Triage, `in_phases` In fase, `hired` Assunto, `engaged` Ingaggiato, `rejected` Scartato; unknown → `bg-muted text-muted-foreground`.
- Phase status → `APPLICATION_PHASE_STATUS_PRESENTATION` in the application-phase presentation module: `pending` Da pianificare, `session_planned` Sessione pianificata, `awaiting_decision` In attesa, `advanced` Avanti, `stopped` Stop.
- Phase outcome → `PHASE_OUTCOME_LABEL` (`advance` Avanti, `stop` Stop) in the same module.
- Session status → `SESSION_STATUS_PRESENTATION`: `scheduled` Pianificata, `in_progress` In corso, `completed` Conclusa, `cancelled` Annullata, `no_show` Non presentata.
- Feedback status → `SESSION_FEEDBACK_STATUS_PRESENTATION`: `draft` Bozza (warning), `submitted` Inviato (success).
- Test outcome → `TEST_OUTCOME_LABEL`: `positive` Positivo, `partial` Parziale, `negative` Negativo, `not_taken` Non svolto.
- Preparation item origin → `PREPARATION_ITEM_ORIGIN_LABEL`: `manual` Manuale, `position` Dalla posizione, `cv` CV, `resume_gap` Lacuna CV; the badge is `variant="outline"`.
- Test state → `ASSESSMENT_STATE_PRESENTATION` via `getAssessmentStatePresentation`, badge `bg-stage-<state>/10 text-stage-<state>`; the candidate-facing test page shows no state name.
- `Position.status` → `getPositionStatusPresentation`: `draft` Bozza warning, `open` Aperta success, `closed` Chiusa muted.
- Engagement type → `ENGAGEMENT_TYPE_LABEL`: `internal` Assunzione interna, `external` Risorsa esterna.
- Phase type → `PHASE_TYPE_LABEL` and `PHASE_TYPE_OPTIONS` in the phase presentation module (`components/positions/phase-presentation.ts`): `screening` Conoscitivo, `technical` Tecnico, `final` Finale.
- Work mode → `WORK_MODE_LABEL`: `onsite` Sede, `hybrid` Ibrido, `remote` Remoto.
- Actor → the user presentation module (`components/users/user-presentation.ts`): `ACTOR_TYPE_LABEL`, `ACTOR_TYPE_OPTIONS`, `ACTOR_BADGE_CLASS` for the admin area and the user selector: `owner` Responsabile, `interviewer` Intervistatore, `admin` Amministratore. The same module holds the user status and email-verification presentation.
- Final decision → the decision presentation module only: `DECISION_OUTCOME_LABEL` (`hired` Assunto, `engaged` Ingaggiato, `rejected` Scartato) and `DECISION_OUTCOME_OPTIONS` in that order. It has no score class.
- "Da preparare" on the position board and the phase page is one derived state, `warning` tint; it has no badge count of its own.
- Score thresholds: per-answer (0–10) ≥7 success, ≥4 warning, else destructive; percentages ≥70 success, ≥40 warning, else destructive. The CV fit score follows the percentage thresholds once brought to 0–100.
- Unsaved changes are a `warning` tint: "Modifiche non salvate" in the preparation and feedback editors.
- The legal reminder is `LegalReminder`, a `role="note"` block in `warning` holding the fixed `LEGAL_REMINDER_TEXT`; there is no Alert component under `components/ui`.

## Page rules

- One `primary` button per page: the next step. Every other action is `variant="outline"`, delete last.
- The rule covers the page, not a confirmation dialog: in a dialog that confirms a destructive action (delete, ban) the confirm button is `destructive` and the cancel is `outline`, as in `DeleteWithConfirm` and the ban dialog.
- Breadcrumbs carry real names (position title, candidate name, phase title, "Sessione"), never "Dettaglio"; no back arrow and no "Torna a…" button.
- At most one badge per item; a hidden or one-line block replaces an empty card; every warning carries the link that fixes it.
- The application page is a vertical story of stops: Triage, one stop per phase (session, interviewers, test outcome, each feedback, advance/stop with its reason), then the final decision. Done: one line plus "Apri"; current: open, holds the primary button; future: dashed with its unlock condition. Never tabs or a separate stepper.
- The position board has the columns Triage, one per phase, Chiuse; a card that waits for the current actor carries one "tocca a te" marker, not several badges.

## Reusable project components

- `PageHeader` with `title`, `description?`, `actionBtns?`, `info?`, `children?` (flow content under the title); the section stripe and eyebrow come from `SectionMark`, which reads the URL (no `section` prop); `PageHeaderSkeleton`, `TableSkeleton`, `FilterBarSkeleton`, `PaginationSkeleton` for Suspense fallbacks.
- `DeleteWithConfirm` (action returning a result or redirecting), `EntityActionsMenu`, `TableRowLink`, `UrlPagination`.
- `rhf-inputs` wrappers for form fields; raw `Controller` only for controls without one (`LLMModelSelect`, `CodeEditor`). `toast` from sonner for feedback.
- `MineToggle` with `label` ("Solo i miei" on the responsible's Agenda), a presentation filter only; preset icons from `getPresetIcon(name)` with `PRESET_ICON_OPTIONS`; section metadata from `SECTIONS`.
- The sidebar is per actor: `NAV_BY_ACTOR` (owner: Le mie azioni, Posizioni, Candidati, Agenda, Test; interviewer: Le mie azioni, Agenda; admin: groups "Elenchi" with the admin lists and "Configurazione" with Preset, Dati di riferimento, MCP), read through `navGroupsFor(actor)`. `SectionMark` builds its eyebrow groups from `NAV_BY_ACTOR`. A new entry is added to `SECTIONS` and to the actor's group, never to a shared list.
- The admin area and its lists ("Utenti", "Motivi", …) use the `section-settings` hue; `/admin/*` paths without their own section fall back to `SECTIONS.adminHome`.
- All UI text, `aria-label` and screen-reader text are Italian.

## Prohibitions

- NEVER use palette classes, hex, `text-white`/`text-black` or arbitrary colours, nor `dark:` colour overrides on top of tokens.
- NEVER build a page title or delete dialog by hand instead of `PageHeader` / `DeleteWithConfirm`.
- NEVER invent a `section-applications` token or a new Agenda token, or add a candidate status badge.
- NEVER render the legal reminder from generated or stored text, or with an Alert component that does not exist.
- NEVER render a criterion, a scorecard, a recommendation or a weighted score: they do not exist in this flow.

## Aperto

- The token assignment of each new status (triage, phase statuses, session statuses, feedback statuses, test outcomes) inside the `stage-*` family.
- The names of the presentation modules not yet in the code (application phase, session, feedback, decision) and whether they are one per entity.
- The labels of the position board column "Chiuse", of the "tocca a te" marker and of the new "Le mie azioni" queues.
