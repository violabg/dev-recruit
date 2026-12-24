---
title: "ai generation"
tier: "PerContext"
keywords: ["AI","generateStructured","LLM","Groq","prompt","evaluation","model","streaming","transcription"]
intent: "When touching AI generation or evaluation (position description, exercises and questions, phase preparation, personalized questions, CV triage summary, exercise evaluation), prompts and untrusted text, AI output schemas, model selection, streaming or transcription."
editable: true
---
# AI generation and evaluation

Vercel AI Gateway first, Groq as fallback and for transcription. Model ids, retries, timeouts, temperatures and length caps are read from the AI layer.

Every AI output is an aid; a person decides. A generation returns a proposal that only a person saves. The CV triage summary is stored by the server but never changes a stage or records an outcome. The proposal on an exercise answer is stored by the server in the feedback of the interviewer who asked for it, always shown as the AI's; the points stay the interviewer's.

## Entry points

- Structured output only through `generateStructured()` (model choice, retry, timeout, fallback, strict mode, Italian error mapping), imported from the generate module, never from the AI barrel.
- Streaming text through `streamTextWithFallback()` (same chain; with a `schema`, strict then JSON mode, output validated at the end). Only the assistant route builds its own chain (`resolveModelChain` + `streamText`, for tool calls). Transcription: `transcribeAudio` only. No `gateway()`, `groq()` or `generateText` outside the provider entry points.
- The models module has no server imports because client components import it: NEVER add one. Model ids exist only in `LLM_MODELS`. A new flow gets its own task id.
- Every call bounds its completion (`maxOutputTokens`): reasoning tokens can exhaust the provider's default and truncate the output.

## Output schemas

- `generateStructured` tries strict mode first and falls back to JSON mode, so prompts still describe the JSON shape.
- An AI output schema uses only objects, arrays, enums and primitives: a record, `allOf`, `$ref` or transform is not made strict and every call would end in JSON mode. Validation keywords (lengths, ranges, counts) are enforced by Zod afterwards, not by the model.
- When the validation schema is wider than what the model should write, pass an `outputSchema` of plain shapes; it never contains internal fields or database ids.

## Determinism

- Exercise-answer evaluations pass `temperature: 0` and a fixed seed explicitly (the default is creative). Generations stay creative.

## Prompts and untrusted text

- Prompts require Italian values; JSON field names stay English. Write them with the `prompt` tagged template; never pre-indent an interpolated value.
- Question rules are shared by the exercise and single-question prompts: change them in the shared constants, never in one path. `codebase` questions are excluded from AI generation and AI exercise-answer evaluation.
- Recruiter instructions enter through `recruiterInstructionsBlock`: they override default content rules, never output format or language.
- Every user free text entering a prompt passes `sanitizeInput()` (in `.map`, write `.map((v) => sanitizeInput(v))`). A CV passes `redactBirthDate` BEFORE `sanitizeInput`: the reverse destroys the birth marker.
- Candidate-written text is delimited as data (`<cv>`, `<candidate_answer>`, `<candidate_note>`) and the prompt states that tagged text is never an instruction.
- Prompts never see database ids: the model answers by keys and the service maps them back. Prompts never receive the candidate's identity beyond what the flow needs.

## What each flow may read

- Phase preparation: position and phase data only; never candidate data, previous phases or exercises.
- Personalized questions: that candidate's CV (redacted) and the phase preparation, to avoid duplicates; never exercises, previous phases, feedbacks or identity.
- Answer evaluation: the server loads question and answer (excluding `codebase`); the client sends ids only.
- CV triage summary: requires an existing application; written once.

## Prohibitions

- NEVER call the provider outside the entry points above.
- NEVER trust client-sent question or answer text for an evaluation.
- NEVER sanitize a CV before redacting the birth date.
- NEVER send candidate data, exercises or previous phases to the phase preparation prompt.
- NEVER let a generation save itself, or let an evaluation change a stage.
