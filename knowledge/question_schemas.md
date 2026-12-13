---
title: "question schemas"
tier: "PerContext"
keywords: ["zod","schema","question","flexible","strict","dbId","question type"]
intent: "When touching question shapes, exercise editor validation, AI question output, database to form mapping, or adding a question type."
editable: true
---
# Question schemas

## Types

- `QuestionType` (Prisma enum) is the authoritative list of persisted types; each type's fields are defined once in `questionSchemas`.
- A multiple-choice `correctAnswer` is an INDEX into `options`.
- A `code_snippet` question puts its code in `codeSnippet`, never in the question text.
- A `codebase` question takes one source only (repository URL or ZIP `archiveUrl`), at most one per exercise, and is excluded from AI question generation and AI answer evaluation.
- A question carries no evaluation criteria: a phase's checklist lives in its preparation.

## Flexible vs strict

- `flexible` (`FlexibleQuestion`): one partial object that keeps `dbId` and `isFavorite`. Used by the editor, the save path and AI output validation. It checks little: never assume a flexible question is complete.
- `strict` (`Question`): discriminated union with every required field; parsing strips `dbId` and `isFavorite`. Used to normalize AI output (`convertToStrictQuestion`) after filling placeholder defaults, never for the editor or save path.
- The database id is `dbId`, never `id`: `useFieldArray` adds its own `id`. Anything that must keep the database link stays flexible (`SavedQuestion` requires `dbId`).
- The model receives one output variant per AI-generable type, exactly that type's fields, no ids. A change to a type's fields updates the validation schemas and output variants together.

## Database ↔ form

- The database → form mapper does not sort: load links ordered.
- `syncExerciseQuestions` writes an exercise's questions and links on save, ordering `codebase` last. A `dbId` updates in place unless shared with another exercise, in which case a changed question is copied to a new non-favorite record. Strip `dbId` to copy. In-place updates preserve `isFavorite` and `createdBy`.
- A question removed from an exercise is deleted only when it is not a favorite and no other exercise links it; otherwise only the link goes. Replaced or removed codebase archive URLs are deleted after the transaction only when unreferenced.

## Schema rules

- Canonical schemas live in the shared schemas module, imported by forms and actions.
- Zod runs with the Italian locale (`z.config(it())`); custom messages are shown verbatim, so write them in Italian.

## Adding a question type

Per-type branches are spread across schemas, AI prompts and output variants, presets, editor, displays, the exercise attempt, evaluation and tests: search every occurrence of an existing type name and cover each.

## Prohibitions

- NEVER validate the editor or the save path with `strict`: it rejects partial questions and drops `dbId`, turning updates into creates.
- NEVER use `id` for a question's database id.
- NEVER add criteria to a question or its link.
