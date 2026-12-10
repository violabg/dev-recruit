# Oracle laws to decide

Proposed laws for the code the whole-turn oracle (`tests/lib/services/turn.oracle.test.ts`) owns but no law covers yet: about 540 open gaps in its 8 owned files. None is adopted: each needs the maintainer's approval before its oracle is written (see the `Oracle tests` block in `CLAUDE.md`). The probes found no bug here: every rule below is what the code does today.

## Decisions oracle (triage, avanti, stop, final decision)

Gaps: `recordFinalDecision`, `stopApplication`, `advanceApplicationPhase`, `triageApplication`, `setApplicationStage`, `assertPositionOwner` (about 160).

- **D1. Only the responsible decides.** For every triage, avanti, stop or final decision by anyone other than the position's responsible, the service refuses with "Solo il responsabile della posizione può decidere" and writes nothing. Authority: guide *ai* ("decisioni … sempre del responsabile"), *candidatura*.
- **D2. A decision records what, who and when.** For every accepted decision, the record holds the outcome, the reason and note as entered, who decided and when (phase: `outcome`, `reasonId`, `note`, `decidedBy`, `decidedAt`; triage: `triageReasonId`, `triageNote`, `triagedBy`, `triagedAt`; final: `decision`, reason, note, `decidedBy`, `decidedAt`), and the application's stage with `stageChangedAt`; an unknown or inactive reason is refused. Authority: guide *candidatura* ("una fase decisa mostra l'esito con chi l'ha deciso e quando"; "Stop … chiede un motivo e una nota facoltativa").
- **D3. The final decision fits the position.** For every final decision: refused before the last phase is advanced and refused a second time; "hired" only for internal positions, "engaged" only for external ones; salary and contract type kept only with "hired", daily rate and duration only with "engaged"; after the last phase Stop is refused and rejection goes through the final decision. Authority: guide *candidatura*.

## "Le mie azioni" and board oracle

Gaps: `getActionCenterData`, `getApplicationsByPosition`, `toActionRow` (about 275). Would also own `getActionCenterForUser` and `getInterviewerPhasesToPrepare`, which no oracle owns.

- **A1. Every row and card describes its application.** For every row of every queue and every board card, candidate name, position title, phase name, responsible, session time, status and panel are those of the application or session it links to. Authority: guide *giorno-per-giorno* ("ogni riga porta all'azione").
- **A2. Phases to prepare.** For every open position, a phase is "da preparare" when its preparation is not ready (checklist + interviewers) and an open application is in that phase or one phase before it (in triage, for the first phase). Authority: Fase 6 decision for "pronta"; the "one phase ahead" part only from the code (question 2).
- **A3. What each person sees.** A responsible sees triage, avanti/stop, without-session, phases to prepare and final decisions of their own positions only; everyone sees their own sessions of today and tomorrow (the rest counted) and their own feedback to write; an interviewer sees the phases where they are a default interviewer or on a planned or running session. Authority: guide *giorno-per-giorno*.

## Path and scheduling oracle

Gaps: `scheduleSession`, `assertInterviewersExist`, `addPositionPhase` (about 50).

- **S1. Scheduling stores what was entered.** For every session scheduled: the chosen time, duration, link (empty becomes none) and exactly the chosen panel; refused on a closed application or decided phase ("Candidatura non trovata o chiusa"), while the phase has an active session, or with an interviewer who does not exist. Authority: guide *colloquio*.
- **P1. A new phase goes last.** For every phase added: after the last phase, with the name and type entered; refused while an application waits for its final decision. Authority: comment of `addPositionPhase`; decision of 2026-12-09.

The other ~45 gaps (`currentApplicationPhase`, `enterPhase`, `refreshPhaseStatus`, `nextTurn`) fall under adopted laws: they need wider histories in the whole-turn oracle, no approval.

## Questions for the maintainer

1. Approve, edit or reject each law: D1, D2, D3, A1, A2, A3, S1, P1.
2. A2: should a phase be "da preparare" one phase before an application reaches it? No document says so.
3. Queue order (triage oldest first; sessions and feedback soonest first): a law, or left free?
4. Who may schedule a session or add a phase? `scheduleSession` and `addPositionPhase` ignore the actor, and their actions only require a signed-in user: another responsible, or an interviewer not on the panel, can do both. Intended (no roles in the POC) → stated as a limit of S1/P1; otherwise a bug, and a law "only the responsible" goes first.

## Probes

Each probe runs the real services on the in-memory Prisma (`tests/mocks/memory-prisma.ts`), never the configured database, through a resolver hook that maps `@/lib/prisma` to it. What they showed:

- Non-owner avanti, stop, triage and final decision: refused, "Solo il responsabile della posizione può decidere".
- Avanti records `advance`, `decidedBy: owner`, `decidedAt`; triage rejection records reason, note, `triagedBy`; an inactive reason is refused ("Motivo non valido").
- Final decision: refused before the last phase; Stop after the last phase refused; "hired" on an external position refused; "engaged" with a salary stores salary `null`.
- `getActionCenterData`: triage oldest first; one application in phase 1 lists both phase 1 and phase 2 as "da preparare"; another responsible sees no row of the owner's positions.
- `scheduleSession` by another responsible or by an interviewer: accepted; an empty link is stored as `null`.
