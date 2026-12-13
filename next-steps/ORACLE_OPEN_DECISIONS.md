# Oracle open decisions

Open questions from the oracle gap work. No law exists for any of them. Each needs a maintainer decision before an oracle or a code change.

Repository-wide gap check (`--seed 20261209`, the 28 files the oracles own): 15 gaps, all listed below.

## 1. Preset create and update: what they store

- Where: `lib/services/presets.ts`, `createPreset` and `updatePreset` (12 gaps).
- Today: the access oracle checks only who may call them (admins). The setup-commands oracle covers deletion only.
- Proposed law: "For every preset create or update by an admin, it stores exactly the fields sent and returns the preset's id; an update of a missing preset is refused and changes nothing."

## 2. `nextTurn` with no current phase

- Where: `lib/utils/next-turn.ts:84`, `if (!phase || phase.status === "stopped") return null` (3 gaps).
- No real command sequence reaches it:
  - a stop moves the application out of `in_phases`;
  - advancing the last phase makes the final decision pending;
  - an entered phase cannot be removed;
  - an admin correction never changes an advanced or stopped phase.
- Only inconsistent data (old rows) can reach it.
- Options:
  - keep it as a guard and accept the gap;
  - make it a law ("such an application shows no turn"), with a seeded inconsistent application to check it.

## 3. Duplicate preset name

- Where: `createPreset` / `updatePreset`.
- Today: a name that already exists fails with a raw Prisma unique-key error (P2002), not a readable message.
- Option: refuse it with a clear message.

## 4. Duplicate interviewers in a preparation

- Where: `lib/services/phase-preparations.ts`, `savePhasePreparation`.
- Today: an interviewer listed twice crashes on the unique key. The form sends each user once, so the setup-commands oracle treats this as a limit.
- Option: refuse it explicitly, or remove the duplicates.

## 5. Removing a question that is not in the exercise

- Where: `lib/services/questions.ts`, `removeQuestionFromExercise`.
- Today: a question that is not a favourite and not linked to any exercise is deleted even when it is not in the exercise named.
- Option: refuse when the question is not in that exercise.

## Also noted

- `tests/lib/services/history.oracle.test.ts` failed once on a random generated history during a group run. It did not reproduce in 8 solo runs or 3 group runs. If it shows up again, keep the printed seed and replay it.
