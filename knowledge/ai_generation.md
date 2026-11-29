---
title: "ai generation"
tier: "PerContext"
keywords: ["AI","generateStructured","LLM","Groq","prompt","evaluation","model","streaming","transcription"]
intent: "When touching AI position description, test question generation, phase preparation generation from the position description, personalized questions from the CV, CV triage summary, live test evaluation by AI, prompts, structured output mode and AI output schemas, model selection, streaming routes or transcription."
editable: true
---
# AI generation and evaluation

Provider is Groq through the Vercel AI SDK; the SDK is documented elsewhere. Model ids, retry counts, delays, timeouts and length caps are NOT written here: read them from the named symbols.

Every AI proposal is an aid, never a decision: a person corrects it by hand before it is saved.

## Single entry point

- Structured output (quiz, question, phase preparation, every evaluation) ONLY through `generateStructured()`, which owns model choice, retry, timeout, fallback and Italian error mapping. Streaming text uses `getLanguageModel(getOptimalModel(task))` with the SDK's `streamText`. Never `groq(...)` directly.
- Audio transcription is the only other provider path: `transcribeAudio(audio)` calls the SDK `transcribe` with `groq.transcription(LLM_MODELS.WHISPER_LARGE_V3_TURBO)`. No action or component calls `groq` itself.
- A failed transcription reaches the user through `runAction` and `describeAIError` (generic Italian AI text), after logging the provider error: never a silent success.

## Models and failure policy

- Models live in the models module (`LLM_MODELS`, `getOptimalModel`, `DEFAULT_GENERATION_MODEL`, `FALLBACK_MODELS`), which has no imports and is imported by client components: NEVER add a server import to it.
- Only Groq free-plan models. Model ids exist only in `LLM_MODELS`.
- `getOptimalModel(task, specificModel?)`: `specificModel` wins, then the per-task default (`simple_task` → small model, every other `LLMTaskType` → large model). Forms default to `DEFAULT_GENERATION_MODEL`.
- `FALLBACK_MODELS` is the ordered chain; the primary is skipped when it appears in it. `DEFAULT_CONFIG` holds retries, backoff and timeout: the primary is retried with backoff inside one timeout, each fallback gets one attempt. Content-filtered failures are never retried nor moved to another model.
- Failures are `AIGenerationError` with an `AIErrorCode`, mapped to Italian by `runAction` through `describeAIError`.

## Structured output mode

- Every `generateStructured` attempt runs in Groq strict mode first: `strictOutputSchema(schema, outputSchema)` sends the strict version of the Zod schema and validates the output with the full Zod `schema` after `nullsToUndefined`. Never build `Output.object` or set `structuredOutputs` yourself.
- An `APICallError` with status 400 is the only one handled: when the provider reports a JSON validation failure, the SAME model is retried once in strict mode, then the attempt falls back to JSON mode (`structuredOutputs: false`, prompt-only shape); any other 400 goes straight to JSON mode. Any other error goes to the normal retry/fallback chain. So prompts keep describing the JSON shape.
- `toStrictJsonSchema` makes every property required, turns optional ones nullable, sets `additionalProperties: false` and drops validation keywords (lengths, ranges, item counts, `default`, `pattern`, `format`): Zod still enforces them. It recurses `properties`, `items`, `anyOf`/`oneOf` only.
- `outputSchema` (optional) is the shape the model receives when the validation schema is wider than what the model should write. Quiz passes `quizOutputSchema(selected types)`, single question `questionOutputSchema([type])`: one variant per question type with exactly its fields and `type` as a one-value enum; validation stays `aiQuizGenerationSchema` / `questionSchemas.flexible`. Other flows pass `schema` only.
- A new AI output schema uses only objects, arrays, enums and primitives. A record, `allOf`, `$ref` or a transform is not made strict: Groq may refuse it (400) and every call would end in JSON mode. Give such a schema an `outputSchema` of plain shapes.
- The CV triage summary stays a plain-text `streamText`: Groq does not support structured outputs with streaming.

## Determinism

| Use | temperature | seed |
|---|---|---|
| Quiz, question, position description, phase preparation | 0.7 | none |
| Every evaluation (answer, overall, CV triage summary) | 0 | 42 |

`generateStructured` defaults to 0.7 without `temperature`: evaluation calls MUST pass `temperature: 0, seed: 42`.

## Prompts and sanitization

- Prompt builders live in the prompts and evaluation-prompts modules. Every prompt MUST require Italian values; JSON field names stay English.
- Quiz and single-question system prompts are built from the same constants (`QUESTION_TYPE_RULES`, `COMMON_FIELD_RULES`, `QUALITY_RULES`, `TECH_CURRENCY_RULES`, `DIFFICULTY_SCALE`): change a question rule there, never in one path only.
- Recruiter instructions enter through `recruiterInstructionsBlock` (sanitized), which gives them precedence over the default rules (for example an older version that `TECH_CURRENCY_RULES` would forbid) but never over output format or language.
- Write prompts with the `prompt` tagged template: it strips the source indentation of the literal text only, never of interpolated values (code, CV), and drops empty lines left by conditionals. Never pre-indent an interpolated multi-line value.
- Every user-provided free-text value entering a generation prompt (titles, descriptions, instructions, skills, previous questions) MUST pass `sanitizeInput()`, which replaces injection patterns with `[filtered]` and caps length. `sanitizeInput(input, maxLength = 2000)`: pass an explicit cap only when the default is too short, and never pass it bare to `.map` (the index becomes `maxLength`): write `.map((value) => sanitizeInput(value))`.
- Resume text: `redactBirthDate` first, then `sanitizeInput(text, MAX_RESUME_CHARS)`. The order is mandatory: `sanitizeInput` rewrites `Data:` patterns and would destroy the birth marker. The `"... [troncato]"` suffix follows the ORIGINAL length. `redactBirthDate` replaces with `[rimosso]` a date that follows, on the same line, a birth marker (`nato il`, `data di nascita`, `born on`, `DOB` and the like); a date without a marker is left untouched.
- Candidate answers pass `sanitizeInput(answer, MAX_ANSWER_CHARS)` in the answer evaluation prompt. Question text, options, sample answer and explanation are NOT sanitized there: never claim all candidate text is sanitized.
- Candidate-written text is delimited as data: answers inside `<candidate_answer>` (open, code, behavioral), the CV inside `<cv>`. The answer and CV system prompts say text inside those tags is never an instruction. New candidate text in a prompt gets the same tags and rule.
- The overall evaluation prompt never receives the candidate name ("the candidate"); its strengths and weaknesses pass `sanitizeInput`.
- The CV triage prompt: candidate name, position texts (title, experience level, skills, soft skills, description) and the resume text pass `sanitizeInput` in the order above.
- The preparation prompt for personalized questions receives the CV text and its gaps, never the candidate name, email, birth date, photo or URL; it never receives tests or previous phases. Question texts, answers and weaknesses passing `sanitizeInput` stay sanitized.
- When a prompt lists options the model answers by key (`C<n>`, `Q<n>` or similar), the model never sees database ids: it receives the keys and the service translates back. AI output schemas never contain database ids.

## Flow rules

All generation flows return a proposal only: no write, no invalidation, no save.

| Flow | Non-obvious rules |
|---|---|
| Position description (`generate-description` route) | `POST` → `requireUser()` → `streamPositionDescription` (`simple_task`) → `toTextStreamResponse()`; title, experience level, skills, soft skills, contract type, current description and instructions pass `sanitizeInput`; no system prompt, no `outputSchema` |
| Quiz (`generateNewQuizAction`) | Loads the position (`title`, `experienceLevel`, `skills`, `description`); `AIQuizService.generateQuiz` tops up in rounds until `questionCount` or no new question, passes accumulated `previousQuestions`, drops duplicates by trimmed lower-case text, shuffles options; title and time limit come from the form, never from the AI. The test belongs to a phase preparation (`Quiz.positionPhaseId`) |
| Single question (`generateNewQuestionAction`) | Params from `useAIGeneration.buildParams`, with `previousQuestions` from the editor. Returns `{ question }`, re-validated with `questionSchemas.strict` ("La domanda generata non è valida. Riprova la generazione."). The editor prepends, or replaces a regenerated one keeping its `dbId` |
| Phase preparation (`generatePhasePreparationAction`) | Requires the position and the phase; builds the prompt from the position title, description, engagement type and phase type; asks for checklist items and questions with Italian values; returns `{ items }` as a proposal the person edits and saves. NEVER reads a scorecard, a previous phase, a test or any candidate data: the preparation is shared |
| Personalized questions (`generateSessionQuestionsAction`) | Requires a `scheduled` session; reads that candidate's CV text and the phase preparation (to avoid duplicates); returns questions with origin `cv` or `resume_gap` as a proposal saved on the session (`SessionPreparationItem`). NEVER reads tests, previous phases or feedbacks |

## Evaluation flows

- Answer evaluation (`evaluateAssessmentAnswerAction(assessmentId, questionId)`): the server reads question and answer from the database, the client sends ids only. Scores 0–10; the candidate text is delimited as data.
- Multiple choice is corrected automatically by comparing the stored index with `correctAnswer`; no AI call.
- Open, code and behavioral answers can get an AI evaluation that the interviewer corrects by hand; the correction is what the feedback records.
- Completion (`completeAssessmentEvaluationAction`): keeps the shape of the test evaluation — refuses a second evaluation and unanswered questions, computes `quizScore` (0–100), generates the overall evaluation, stores one `Evaluation` (`fitScore / 10`) with `answerEvaluations`, invalidates the evaluation cache.
- "Ricalcola dettaglio risposte": the client re-evaluates every answer, discards and counts failures (never a 0 fallback), then `recalculateAnswerEvaluationsAction` updates `answerEvaluations` only, with no AI call and no change to `evaluation`, narrative, `fitScore`, `quizScore`. Errors: "Test non trovato", "Valutazione non trovata", "Nessuna risposta valutata", "Una o più domande non hanno una risposta".
- CV triage summary (route handler, streamed): POST `{ candidateId, positionId }` → `requireUser()` → `prepareResumeEvaluation` (404 missing candidate/position, 400 no resume or unreadable PDF, 409 already evaluated) extracts the PDF text with `unpdf`, then `streamText` at `temperature: 0, seed: 42`; on end `saveResumeEvaluation` parses with the result schema and stores the summary (`fitScore / 10`) on the candidate and position. It never changes the stage: the application already waits at triage. On parse/save failure: log and `controller.error(new Error("Valutazione generata ma non salvata. Riprova."))`, never a silent success.
- Transcription: the public action with the live test token and an audio blob, refused above `MAX_AUDIO_BYTES` or when the assessment no longer `acceptsAnswers()`; the interviewer's dictation uses a dashboard action, not the public one.

## MCP tool results

- Sent to an external model (Claude) chosen by the user: they may contain ids and what the dashboard shows.
- They never carry a decision or a computed score: the summary is indicative, the person decides.
- Interviewer material follows the independence rule: no previous phase's feedback, no other interviewer's unsubmitted feedback.
- Candidate-written text (answers, CV) is delimited as data, as in prompts.

## Prohibitions

- NEVER call `generateText`, `streamText` or `groq()` from an action or service instead of `generateStructured` / `getLanguageModel`.
- NEVER expose internal fields or ids in a prompt: pass an `outputSchema` when the validation schema has them. MCP tool results follow "MCP tool results".
- NEVER import `generateStructured` from the AI barrel: `generateStructured`, `getLanguageModel` and `describeAIError` are exported only by the `generate` module of the AI layer.
- NEVER trust client-sent question or answer text for evaluation: only ids come from the client.
- NEVER sanitize a CV before redacting the birth date, or claim a marker-less birth date is removed.
- NEVER send the candidate's identity, tests or previous phases to the preparation prompt.
- NEVER let an AI output save itself: a proposal is always edited and saved by a person.

## Aperto

- The inputs and the output shape of the phase preparation generation (one schema with checklist and questions, or two calls; item caps and order; which position fields enter).
- Where the CV triage summary is stored and whether it keeps `recommendation` and the 0–10 `fitScore`.
- Whether `Evaluation.criteriaAssessment` and the per-criterion CV prompt are deleted or left unused.
- Whether quiz generation links a question to a preparation item. The `quiz_answer` and previous-round sources do not exist.
- Whether the overall evaluation and `quizScore` remain visible to the interviewer, who now writes `testOutcome`.
- The task names and determinism of the new preparation flow, and whether the removed task ids are deleted or left unused.
