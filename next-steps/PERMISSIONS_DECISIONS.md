# Permission decisions (2026-12-12)

Decided by the maintainer, one by one, from the review of the 18 permission checks (Excel `DevRecruit-azioni-per-ruolo.xlsx`, sheet *Verifiche*). Each one is a maintainer's decision: the authority for the laws that will enforce it. None is implemented yet.

Actors: *responsible* = the position's responsible; *other responsible* = a user with the Responsabile role who is not; *assigned* = on the session's panel; *default interviewer* = default interviewer of the phase; *admin*.

1. **CV questions, interviewers.** Among interviewers, only those assigned to the session prepare its personal questions (not the phase's default interviewers who are not on the panel). Unchanged.
2. **CV questions, other roles.** Responsible, assigned interviewers and admin. Another responsible only if assigned.
3. **Same rule everywhere.** Read, generate, add, edit, delete, save: same check in UI, server actions and MCP.
4. **CV formats.** Add Word (.docx) support. Disable "Genera dal CV" when the CV is missing or unusable and say why. Manual entry always available. No OCR.
5. **Regenerating.** AI proposal opens in a preview: keep existing questions, pick which to add, edit before confirming, no duplicates, full replace only with explicit confirmation.
6. **Starting the session.** Warn about unsaved question edits before start (save, discard, cancel). During the session, assigned interviewers may add manual questions, shared with the whole panel; prepared questions stay unchanged. No AI during the session.
7. **Positions.** Every responsible reads every position. Only the responsible and admin edit it (description, path, close/reopen). The responsible may transfer it; admin may reassign any. Transfer needs explicit confirmation and is recorded in a history.
8. **Candidate personal data.** Responsible and admin: full. Other responsibles: read, as with positions. Interviewers: name and CV only for candidates of sessions they are assigned to. Email: responsibles and admin only. Same rule on direct URLs, Assistant and MCP.
9. **Practical info (RAL/rate, notice, availability, work mode, location).** Official values: read and edit by responsible and admin only. Interviewers record what they heard in their own feedback; the responsible compares and imports single values into the official fields with confirmation. Never overwritten automatically.
10. **Path and phase preparation.** Path structure (add, delete, rename, reorder phases) and choice of default interviewers: responsible and admin. Checklist, common questions (manual or AI) and exercise of a phase: responsible, that phase's default interviewers, admin. Everyone reads the path.
11. **Sessions.** Organising (schedule, time, duration, link, panel, cancel, reschedule): responsible and admin. Calendar invite, summary, personal questions, no-show: responsible, assigned, admin. Start, open/share exercise, conclude: assigned and admin (responsible only if assigned). Own feedback: assigned only (admin only if assigned).
12. **Independent feedback.** Every participant, whatever their role, reads colleagues' feedback, exercise outcomes and practical info only after sending their own. Anyone sees who has already sent. A responsible not on the panel reads feedback as it arrives. Same in every view, Assistant and MCP. Admin intervenes from the admin area.
13. **Exercise score.** Individual score per assigned interviewer, AI evaluation available to each, editable until their own submission. Others' scores visible after own submission; responsible not on the panel and admin see all. Average shown as information only. Admin may reopen a final evaluation.
14. **Final decision visibility.** Other responsibles see outcome, date and author only. Reason, notes, RAL, contract type, daily rate, duration: responsible and admin. Interviewers: nothing. Only the responsible records; only admin corrects.
15. **Library, presets, reference data.** Exercises: create/edit/copy/remove from phase for the responsible's own positions and default interviewers' phases; permanent deletion admin only. Own favourite questions: everyone; deleting shared questions admin only. Editing a question shared by other exercises makes an independent copy. Presets: everyone uses and creates shared presets; editing and deleting admin only. Reference data (languages, frameworks, databases, tools, soft skills, contracts, seniority): everyone may add, with duplicate detection (case/punctuation equal → block; known alias → suggest existing; similar → warn and confirm; distinct like Java/JavaScript → allow). Edit, reorder, delete: admin only.
16. **Assistant and MCP.** Exactly the user's permissions, all decisions above included. Saves and scheduling only with confirmation. Never decide, never delete permanently. Every operation attributed to the real user and checked on the server.
17. **Admin corrections.** Guided corrections: undo stop, back to an earlier phase, undo final decision, reopen feedback or evaluation, each keeping application, phase, session and feedback consistent. Reason required; history with author, date, before and after; undo from the history; notice to the responsible in Le mie azioni. Raw record edits stay available for rare cases, with the same history and explicit confirmation. An admin-set decision records author and date.
18. **POC identity selector.** Unchanged: with `POC_MODE=true` any signed-in user may act as any non-banned user, admin included, and actions are attributed to the chosen identity. Accepted because the POC runs on fake data only.

## Effect on `ORACLE_LAWS.md`

- Question 4 (who may schedule a session or add a phase) is answered by decisions 10 and 11: only the responsible and admin.
- D1 still holds; decision 17 adds admin corrections as the only other path.

## Answers on reading (2026-12-12, same day)

- MCP is out of scope for now (it may be retired): the read laws cover the dashboard only.
- Another responsible not on the panel reads the feedback as it arrives, like the position's responsible.
- Triage note, do-not-contact note and CV evaluation: every responsible reads them, as the position (decision 8).

## Implementation status (2026-12-13)

Implemented in the dashboard, each with its oracle (MCP excluded, see above):

- 1–3, 7, 8, 10–12, 14, 16 (dashboard part), 17: access, visibility, history and guided-corrections oracles.
- 4: `.docx` CV reading (`lib/utils/docx-text.ts`), unusable-CV reasons (`resumeSupport`); oracle `resume-text`.
- 5, 6: CV proposal preview, unsaved-questions warning before start, live questions shared by the panel; oracle `session-questions`.
- 9: per-interviewer practical info, import into the official field with confirmation (`importPracticalInfoValue`).
- 13: per-interviewer exercise points in the own feedback (`saveExerciseScores`); admin reopens a final evaluation (`adminReopenEvaluation`); oracles `exercise-scores`, `guided-corrections`, `history`.
- 15: shared questions copied on edit (`syncExerciseQuestions`, oracle `exercise-questions`); reference-label duplicate detection (`classifyLabel`, oracles `reference-labels`, `reference-data`); admin-only buttons hidden for presets and reference data; default lists extended in `components/positions/data.ts`.

Questions settled during implementation:

- Exercise points live in the interviewer's own feedback and change until it is sent; others see totals and per-question points only after their own submission; the average is information only, the final evaluation is the completed one.
- Reopening an evaluation is refused once its phase is advanced or stopped (undo the phase decision first).
- A copy of a shared question is never a favourite; the original keeps its favourite flag.
- Another name or a close spelling of a reference item is added only after confirmation; an admin rename is refused only for an exact duplicate.
- The seed skips a default item that repeats (same, other name, close spelling) an item users already added.
