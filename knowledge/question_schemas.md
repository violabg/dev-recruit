---
title: "question schemas"
tier: "PerContext"
keywords: ["zod","schema","question","flexible","strict","dbId","question type"]
intent: "When touching question shapes, exercise editor validation, AI or MCP question output, database to form mapping, or adding a question type."
editable: true
---
# Question schemas

## Types

- `QuestionType` is shared by the Prisma enum and the base schemas; each type's fields are defined once in `questionSchemas`.
- A multiple-choice `correctAnswer` is an INDEX into `options`. The code of a code question goes in `codeSnippet`, never in the question text.
- A question verifies nothing: no criteria on the question or its link. A phase's checklist lives in its preparation.

## Flexible vs strict

- `flexible` (`FlexibleQuestion`): one partial object that keeps `dbId` and `isFavorite`. Used by the editor, the save path, MCP drafts and AI output validation. It checks little: never assume a flexible question is complete.
- `strict` (`Question`): discriminated union with every required field; parsing strips `dbId` and `isFavorite`. Used only to normalize AI output: the service fills placeholder defaults and parses strict before the editor sees it.
- The database id is `dbId`, never `id`: `useFieldArray` adds its own `id`. Anything that must keep the database link stays flexible (`SavedQuestion` requires `dbId`).
- The model receives one output variant per type, exactly that type's fields, no ids. A change to a type's fields updates the validation schemas, the output variants and the MCP draft description together.

## Database ↔ form

- The database → form mapper does not sort: load links ordered.
- `syncExerciseQuestions` writes an exercise's questions and links on save. A `dbId` updates in place; strip it to copy. An update never changes `isFavorite` or `createdBy`.
- A question removed from an exercise is deleted only when it is not a favorite and no other exercise links it; otherwise only the link goes.

## Schema rules

- Every schema lives in the shared schemas, imported by forms and actions; no inline `z.object`.
- Zod runs with the Italian locale; custom messages are shown verbatim, so write them in Italian.

## Adding a question type

Per-type branches are spread across schemas, AI prompts and output variants, MCP schemas and widgets, presets, editor, displays, the exercise attempt, evaluation and tests: search every occurrence of an existing type name and cover each.

## Prohibitions

- NEVER validate the editor or the save path with `strict`: it rejects partial questions and drops `dbId`, turning updates into creates.
- NEVER use `id` for a question's database id.
- NEVER add criteria to a question or its link.
