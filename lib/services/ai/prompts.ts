/**
 * AI Service Prompts
 *
 * Prompt builders of every generation call: questions, exercises and position
 * descriptions. Question and exercise prompts share one set of rules
 * (QUESTION_TYPE_RULES, TECH_CURRENCY_RULES, DIFFICULTY_SCALE) so both paths
 * ask for the same quality.
 */

import { bullets, prompt } from "./prompt-text";
import { sanitizeInput } from "./sanitize";
import type {
  BaseQuestionParams,
  BehavioralScenarioQuestionParams,
  CodeSnippetQuestionParams,
  GeneratePositionDescriptionParams,
  GenerateQuestionParams,
  GenerateExerciseParams,
  MultipleChoiceQuestionParams,
  OpenQuestionParams,
} from "./types";

// ====================
// SHARED RULES
// ====================
// One source for the rules every question prompt (single question and whole
// exercise) applies, so both paths ask for the same quality.

const OUTPUT_LANGUAGE_RULE =
  "JSON field names stay in English; every text value is written in Italian. Code, identifiers and established technical terms (hook, closure, race condition, deadlock, ...) keep their original form.";

/** Keeps generated content on current versions and idioms */
export const TECH_CURRENCY_RULES = prompt`
  Technology currency (questions, options, code, sample answers):
  - Target the current stable major version of every language, framework and library involved (the most recent one you know well) and its current idioms and recommended APIs.
  - Never use deprecated or legacy APIs and patterns (for example React class components and legacy lifecycle methods, \`var\` in JavaScript, callback-style Node.js APIs where a promise API exists, CommonJS where ES modules are the norm, Python 2 idioms, Java without records, \`var\` or switch expressions where they are idiomatic, jQuery for DOM work) UNLESS the recruiter instructions or the required skills explicitly ask for a legacy stack or an older version: then use exactly that version.
  - A question may be about a legacy topic (for example migrating away from a deprecated API) only when that skill is still relevant today.
  - Never invent APIs, options, flags or version numbers: when unsure that a feature exists in the current stable version, use a well-established one.
  - Test behaviour and reasoning, not release trivia: never write a version number in a question unless the skills or the instructions mention it.
  - Current defaults to assume unless told otherwise: Next.js App Router with Server Components, Server Actions and route handlers (the pages router, getServerSideProps and getStaticProps are legacy); React function components with hooks, data loaded on the server or through a data-fetching library rather than fetch inside useEffect; Node.js ES modules with the built-in fetch; TypeScript in strict mode with no \`any\`; Python 3 with type hints; Java 17+ with records; .NET 8+.
`;

const DIFFICULTY_SCALE = prompt`
  Difficulty scale (1-5):
  1. basic concepts and everyday usage
  2. common tasks with the standard APIs
  3. realistic problems that need an understanding of how things work and of the typical pitfalls
  4. non-trivial trade-offs, edge cases, performance, concurrency or security
  5. expert depth: internals, architecture at scale, subtle bugs
  Calibrate on the experience level too: junior = fundamentals used correctly, mid = autonomous work on real features, senior/lead = design decisions, trade-offs and risks.
`;

const QUESTION_TYPE_RULES = {
  multiple_choice: prompt`
    Multiple choice (\`type: "multiple_choice"\`):
    - question: tests applied understanding (what this code/configuration does, which approach fits a concrete situation, what causes a given behaviour), never a definition or the expansion of an acronym. One paragraph; a short inline expression in backticks is allowed, longer code belongs to code_snippet questions.
    - options: exactly 4 Italian strings, mutually exclusive, similar in length and style; exactly one is unambiguously correct; every distractor reflects a real misconception. Never "tutte le precedenti" or "nessuna delle precedenti".
    - correctAnswer: zero-based index (0-3) of the correct option.
    - explanation: why the correct option is right and why the most tempting distractor is wrong. Never refer to options by letter or position: they are shuffled.
  `,
  open_question: prompt`
    Open question (\`type: "open_question"\`):
    - question: asks to explain, compare, justify a decision or describe an approach, preferably starting from a concrete situation. It NEVER asks to write code ("Spiega...", "Confronta...", "Come affronteresti..." are fine; "Scrivi una funzione...", "Implementa..." are not).
    - sampleAnswer: the key points a strong answer covers, compact, usable as grading reference.
    - explanation: what to reward and the most common mistakes.
    - Do not include codeSnippet or sampleSolution.
  `,
  code_snippet: prompt`
    Code question (\`type: "code_snippet"\`):
    - question: states precisely what to do (find and fix the bug, or improve the code) and the expected behaviour; it contains no code and never reveals where the problem is.
    - codeSnippet: self-contained, realistic production-style code (imports included), idiomatic for the current version of the language. It contains NO comment that names or hints at the problem (never "// bug", "// errore", "// fix", "// TODO" or similar): the candidate must find it. The problem must be one that really happens with the current version, not only with old ones.
    - sampleSolution: the complete corrected code (not a diff), correct and runnable, changing only what the task needs plus clearly justified improvements.
    - language: lowercase identifier of the language of BOTH snippets (javascript, typescript, python, java, kotlin, csharp, php, go, rust, ruby, swift, sql, ...).
    - explanation: what was wrong, why the fix works, which alternative fixes are also acceptable.
  `,
  behavioral_scenario: prompt`
    Behavioral scenario (\`type: "behavioral_scenario"\`):
    - question: a realistic situation of a software team (incident, code review, deadline, technical disagreement, onboarding, stakeholder pressure) and how the candidate would act; no code.
    - sampleAnswer: the behaviours a strong answer shows (judgment, communication, collaboration, risk awareness).
    - explanation: what to reward and which answers are red flags.
  `,
} as const;

const COMMON_FIELD_RULES = prompt`
  Every question also has:
  - keywords: 3-6 short terms with the concepts the question verifies.
  - Omit optional fields that do not apply; no extra fields.
`;

const QUALITY_RULES = prompt`
  Quality bar:
  - Practical and job-relevant: what a person in this role meets in real work.
  - Unambiguous: one clear reading, no trick questions, no dependence on undocumented behaviour.
  - Technically exact: if you are not certain an answer is correct, write a different question.
`;

/** Instructions of the recruiter: they win over the default rules */
function recruiterInstructionsBlock(instructions: string | undefined): string {
  const sanitized = instructions ? sanitizeInput(instructions) : "";
  if (!sanitized) return "";
  return prompt`
    Recruiter instructions (follow them; they take precedence over the default rules, for example a requested older version or a specific topic, but never over the output format or the language):
    ${sanitized}
  `;
}

function previousQuestionsBlock(
  previousQuestions: { question: string }[] | undefined,
): string {
  if (!previousQuestions || previousQuestions.length === 0) return "";
  return prompt`
    Avoid repeating these existing questions (do not paraphrase them either; cover different concepts):
    ${bullets(previousQuestions.map((q) => sanitizeInput(q.question)))}
  `;
}

/**
 * Builds common context shared across all question types
 */
function buildCommonContext(params: BaseQuestionParams): string {
  return prompt`
    Position: "${sanitizeInput(params.positionTitle)}" (exercise "${sanitizeInput(params.exerciseTitle)}")
    - Experience level: ${sanitizeInput(params.experienceLevel)}
    - Required skills: ${params.skills.map((value) => sanitizeInput(value)).join(", ")}
    - Difficulty level: ${params.difficulty || 3}/5

    ${recruiterInstructionsBlock(params.instructions)}

    ${previousQuestionsBlock(params.previousQuestions)}
  `;
}

function buildSingleQuestionSystemPrompt(
  type: keyof typeof QUESTION_TYPE_RULES,
  label: string,
  example: string,
): string {
  return prompt`
    You are a senior technical interviewer writing ${label} questions for developer assessments.

    Answer ONLY with one valid JSON object for a single question (NOT an array). ${OUTPUT_LANGUAGE_RULE}

    ${QUESTION_TYPE_RULES[type]}

    ${COMMON_FIELD_RULES}

    ${QUALITY_RULES}

    ${TECH_CURRENCY_RULES}

    ${DIFFICULTY_SCALE}

    Example Structure:
    ${example}
  `;
}

const MULTIPLE_CHOICE_EXAMPLE = `{"type":"multiple_choice","question":"Devi caricare in parallelo i dati di tre servizi indipendenti e mostrare quelli disponibili anche se uno dei servizi fallisce. Quale approccio è il più adatto?","options":["Usare Promise.allSettled e gestire separatamente i risultati con status \\"rejected\\"","Usare Promise.all, che in caso di errore restituisce comunque i risultati riusciti","Usare Promise.race per ottenere la prima risposta e ignorare le altre","Eseguire le chiamate in sequenza con await dentro un ciclo for"],"correctAnswer":0,"keywords":["Promise.allSettled","concorrenza","gestione errori"],"explanation":"Promise.allSettled attende tutte le promise e riporta l'esito di ciascuna, quindi i dati riusciti restano utilizzabili. Promise.all invece viene rifiutata al primo errore e perde gli altri risultati."}`;

const OPEN_QUESTION_EXAMPLE = `{"type":"open_question","question":"In un'applicazione React con molte pagine, lo stato del carrello viene letto da componenti molto distanti tra loro e i re-render sono diventati un problema. Come decideresti tra Context, una libreria di stato esterna e lo stato del server gestito da una libreria di data fetching? Motiva i trade-off.","keywords":["React","state management","re-render","server state"],"sampleAnswer":"Distingue stato del server (cache, invalidazione: libreria di data fetching) da stato client; spiega che Context ri-renderizza tutti i consumer al cambio di valore e va diviso o memoizzato; propone una libreria con selettori per stato client condiviso e frequente; valuta complessità, DevTools e dimensione del team.","explanation":"Premiare la separazione tra stato server e client e la comprensione del costo dei re-render; errore tipico: mettere tutto in un unico Context."}`;

const CODE_SNIPPET_EXAMPLE = `{"type":"code_snippet","question":"La funzione dovrebbe restituire i dati dell'utente o lanciare un errore se la risposta HTTP non è positiva, ma restituisce sempre dati non validi. Individua e correggi il problema.","codeSnippet":"type User = { id: string; name: string };\\n\\nexport async function fetchUser(userId: string): Promise<User> {\\n  const response = fetch(\`/api/users/\${userId}\`);\\n  const user = await response.json();\\n  return user;\\n}","sampleSolution":"type User = { id: string; name: string };\\n\\nexport async function fetchUser(userId: string): Promise<User> {\\n  const response = await fetch(\`/api/users/\${userId}\`);\\n  if (!response.ok) {\\n    throw new Error(\`Richiesta fallita: \${response.status}\`);\\n  }\\n  return (await response.json()) as User;\\n}","language":"typescript","keywords":["async/await","fetch","gestione errori"],"explanation":"Manca await prima di fetch, quindi response è una Promise e json() non esiste su di essa; inoltre va controllato response.ok. È accettabile anche validare il payload con uno schema."}`;

const BEHAVIORAL_EXAMPLE = `{"type":"behavioral_scenario","question":"Mancano due giorni al rilascio e un collega propone di saltare gli esercizi di integrazione per rispettare la scadenza. Come gestisci la situazione?","sampleAnswer":"Valuta il rischio concreto, propone alternative (ridurre lo scope, eseguire gli esercizi sui flussi critici, feature flag), comunica rischi e opzioni al team e al responsabile, cerca un accordo esplicito su priorità e responsabilità.","keywords":["gestione del rischio","comunicazione","qualità"],"explanation":"Premiare equilibrio tra urgenza e qualità e la trasparenza verso gli stakeholder; segnale negativo: accettare o rifiutare senza valutare l'impatto."}`;

/** Detail lines of the optional generation settings */
const DISTRACTOR_COMPLEXITY = {
  simple: "distractors clearly wrong for someone who knows the topic",
  moderate: "plausible distractors based on common misconceptions",
  complex:
    "distractors that differ from the correct answer by one subtle detail",
} as const;

const RESPONSE_LENGTH = {
  short: "answerable in 3-5 sentences",
  medium: "answerable in one or two paragraphs",
  long: "needs a structured answer of several paragraphs",
} as const;

const CODE_COMPLEXITY = {
  basic: "8-15 lines, a single function",
  intermediate: "15-30 lines, a few cooperating functions",
  advanced:
    "25-45 lines, several interacting parts (async flow, state, types or concurrency)",
} as const;

const BUG_TYPE = {
  syntax:
    "a compile-time or syntax/type error that developers really make in this language",
  logic: "a logic error (wrong condition, off-by-one, wrong state update, missed edge case)",
  performance:
    "a performance problem (needless work in a loop, N+1 queries, blocking call, missing memoization or index)",
  security:
    "a real vulnerability (injection, missing authorization check, XSS, unsafe deserialization, secret in code)",
} as const;

/** Language identifiers recognised in the skills, most specific first */
const LANGUAGE_HINTS: [RegExp, string][] = [
  [/typescript|\bts\b|angular|nestjs|deno/i, "typescript"],
  [/javascript|\bjs\b|node|react|vue|svelte|next\.?js|express/i, "javascript"],
  [/python|django|flask|fastapi|pandas/i, "python"],
  [/kotlin/i, "kotlin"],
  [/\bjava\b|spring|jakarta|quarkus/i, "java"],
  [/c#|csharp|\.net|asp\.net|blazor/i, "csharp"],
  [/php|laravel|symfony/i, "php"],
  [/golang|^go$|\bgo\b/i, "go"],
  [/rust/i, "rust"],
  [/ruby|rails/i, "ruby"],
  [/swift/i, "swift"],
  [/dart|flutter/i, "dart"],
  [/scala/i, "scala"],
  [/c\+\+|cpp/i, "cpp"],
  [/\bsql\b|postgres|mysql|sql server|oracle/i, "sql"],
];

/**
 * Language of a code question from the skills, or undefined when none of
 * them names a language (the model then picks the most relevant one).
 */
export function inferCodeLanguage(skills: readonly string[]): string | undefined {
  for (const [pattern, language] of LANGUAGE_HINTS) {
    if (skills.some((skill) => pattern.test(skill))) return language;
  }
  return undefined;
}

// ====================
// QUESTION TYPE PROMPT BUILDERS
// ====================

/**
 * Prompt builders for each question type
 */
export const questionPromptBuilders = {
  multiple_choice: {
    system: () =>
      buildSingleQuestionSystemPrompt(
        "multiple_choice",
        "multiple choice",
        MULTIPLE_CHOICE_EXAMPLE,
      ),

    user: (params: MultipleChoiceQuestionParams): string =>
      prompt`
        ${buildCommonContext(params)}

        Additional Requirements:
        ${bullets([
          params.focusAreas?.length &&
            `Focus areas: ${params.focusAreas.map((value) => sanitizeInput(value)).join(", ")}`,
          params.distractorComplexity &&
            `Distractor complexity: ${params.distractorComplexity} (${DISTRACTOR_COMPLEXITY[params.distractorComplexity]})`,
        ]) || "- none"}

        Generate exactly 1 multiple choice question.
      `,
  },

  open_question: {
    system: () =>
      buildSingleQuestionSystemPrompt(
        "open_question",
        "open question",
        OPEN_QUESTION_EXAMPLE,
      ),

    user: (params: OpenQuestionParams): string =>
      prompt`
        ${buildCommonContext(params)}

        Additional Requirements:
        ${bullets([
          "The question must NOT ask to write code: it asks to explain, compare or justify.",
          params.expectedResponseLength &&
            `Expected response length: ${params.expectedResponseLength} (${RESPONSE_LENGTH[params.expectedResponseLength]})`,
          params.evaluationCriteria?.length &&
            `Evaluation criteria: ${params.evaluationCriteria.map((value) => sanitizeInput(value)).join(", ")}`,
        ])}

        Generate exactly 1 open question.
      `,
  },

  code_snippet: {
    system: () =>
      buildSingleQuestionSystemPrompt(
        "code_snippet",
        "code snippet",
        CODE_SNIPPET_EXAMPLE,
      ),

    user: (params: CodeSnippetQuestionParams): string => {
      const language = params.language
        ? sanitizeInput(params.language)
        : inferCodeLanguage(params.skills);
      const bugType = params.bugType?.trim() ? params.bugType : undefined;

      return prompt`
        ${buildCommonContext(params)}

        Additional Requirements:
        ${bullets([
          language
            ? `Programming language: ${language}. Both codeSnippet and sampleSolution are written in ${language} and "language" is "${language}".`
            : "Programming language: the one most relevant to the required skills; both snippets use it and \"language\" names it.",
          bugType
            ? `Question type: bug fixing. Bug type focus: ${bugType} (${BUG_TYPE[bugType]}).`
            : "Question type: code improvement/analysis. The code works but has a clear, gradable problem of readability, robustness or performance; the solution fixes it.",
          params.codeComplexity &&
            `Code complexity: ${params.codeComplexity} (${CODE_COMPLEXITY[params.codeComplexity]})`,
          params.includeComments !== undefined &&
            (params.includeComments
              ? "Include comments: yes, brief comments on intent that never point at the problem"
              : "Include comments: no"),
        ])}

        Generate exactly 1 code snippet question.
      `;
    },
  },

  behavioral_scenario: {
    system: () =>
      buildSingleQuestionSystemPrompt(
        "behavioral_scenario",
        "behavioral scenario",
        BEHAVIORAL_EXAMPLE,
      ),

    user: (params: BehavioralScenarioQuestionParams): string =>
      prompt`
        ${buildCommonContext(params)}

        Additional Requirements:
        ${bullets([
          "No code implementation required.",
          params.expectedResponseLength &&
            `Expected response length: ${params.expectedResponseLength} (${RESPONSE_LENGTH[params.expectedResponseLength]})`,
          params.evaluationCriteria?.length &&
            `Evaluation criteria: ${params.evaluationCriteria.map((value) => sanitizeInput(value)).join(", ")}`,
        ])}

        Generate exactly 1 behavioral scenario question.
      `,
  },
} as const;

/**
 * Builds system and user prompts for a specific question type.
 * Handles type narrowing to ensure proper parameter matching.
 */
export function buildQuestionPrompts(params: GenerateQuestionParams): {
  systemPrompt: string;
  userPrompt: string;
} {
  switch (params.type) {
    case "multiple_choice":
      return {
        systemPrompt: questionPromptBuilders.multiple_choice.system(),
        userPrompt: questionPromptBuilders.multiple_choice.user(params),
      };
    case "open_question":
      return {
        systemPrompt: questionPromptBuilders.open_question.system(),
        userPrompt: questionPromptBuilders.open_question.user(params),
      };
    case "code_snippet":
      return {
        systemPrompt: questionPromptBuilders.code_snippet.system(),
        userPrompt: questionPromptBuilders.code_snippet.user(params),
      };
    case "behavioral_scenario":
      return {
        systemPrompt: questionPromptBuilders.behavioral_scenario.system(),
        userPrompt: questionPromptBuilders.behavioral_scenario.user(params),
      };
    default:
      throw new Error(
        `Unsupported question type: ${(params as GenerateQuestionParams).type}`,
      );
  }
}

// ====================
// EXERCISE PROMPT BUILDERS
// ====================

/**
 * Builds the system prompt for exercise generation.
 */
export function buildExerciseSystemPrompt(): string {
  return buildBaseExerciseSystemPrompt();
}

function buildBaseExerciseSystemPrompt(): string {
  return prompt`
    You are a technical recruitment expert and senior technical interviewer specializing in creating assessment exercises for developers.

    Answer ONLY with one valid JSON object: { "title": string, "questions": [ ... ] }. ${OUTPUT_LANGUAGE_RULE}

    Question types and their fields:

    ${QUESTION_TYPE_RULES.multiple_choice}

    ${QUESTION_TYPE_RULES.open_question}

    ${QUESTION_TYPE_RULES.code_snippet}

    ${QUESTION_TYPE_RULES.behavioral_scenario}

    ${COMMON_FIELD_RULES}

    ${QUALITY_RULES}

    ${TECH_CURRENCY_RULES}

    ${DIFFICULTY_SCALE}

    Example Structure:
    {"title":"Exercise per Sviluppatore Frontend Senior","questions":[${MULTIPLE_CHOICE_EXAMPLE},${CODE_SNIPPET_EXAMPLE}]}
  `;
}

/**
 * Builds the user prompt for exercise generation.
 */
export function buildExercisePrompt(params: GenerateExerciseParams): string {
  const questionTypes = [
    params.includeMultipleChoice && "multiple_choice",
    params.includeOpenQuestions && "open_question",
    params.includeCodeSnippets && "code_snippet",
    params.includeBehavioralScenarios && "behavioral_scenario",
  ].filter((type): type is string => Boolean(type));

  return prompt`
    Create a technical exercise for the position "${sanitizeInput(params.positionTitle)}" with ${params.questionCount} questions.

    Position Details:
    - Experience Level: ${sanitizeInput(params.experienceLevel)}
    - Required Skills: ${params.skills.map((value) => sanitizeInput(value)).join(", ")}
    ${params.description ? `- Description: ${sanitizeInput(params.description)}` : ""}

    Exercise Requirements:
    - Title: ${sanitizeInput(params.exerciseTitle)}
    - Number of questions: ${params.questionCount}
    - Difficulty level: ${params.difficulty}/5 (individual questions may vary by one level around it)
    - Question types to include: ${questionTypes.join(", ")}

    ${recruiterInstructionsBlock(params.instructions)}

    ${previousQuestionsBlock(params.previousQuestions)}

    Composition:
    - Use every listed question type at least once when the question count allows, and only the listed types.
    - Spread the questions over the required skills, weighting the most central ones; no two questions test the same concept.
    - Order the questions from easier to harder.

    Generate exactly ${params.questionCount} questions.
  `;
}

// ====================
// POSITION DESCRIPTION PROMPT
// ====================

/**
 * Builds prompt for position description generation
 */
export function buildPositionDescriptionPrompt(
  params: GeneratePositionDescriptionParams,
): string {
  const sanitizedTitle = params.title ? sanitizeInput(params.title) : "Not specified";
  const sanitizedExperience = params.experienceLevel
    ? sanitizeInput(params.experienceLevel)
    : "Not specified";
  const sanitizedSkills = params.skills.length
    ? params.skills.map((value) => sanitizeInput(value)).join(", ")
    : "Not specified";
  const sanitizedSoftSkills = params.softSkills
    ? params.softSkills.map((value) => sanitizeInput(value)).join(", ")
    : "Not specified";
  const sanitizedContract = params.contractType
    ? sanitizeInput(params.contractType)
    : "Not specified";
  const sanitizedCurrentDescription = params.currentDescription
    ? sanitizeInput(params.currentDescription)
    : "";
  const sanitizedInstructions = params.instructions
    ? sanitizeInput(params.instructions)
    : "";

  return prompt`
    You are a senior technical recruiter writing concise Italian job descriptions for a modern tech team.
    Write a short summary (4-8 sentences) of the role: the team context, the main responsibilities, the required experience and the key technologies, named in their current form.
    Do not invent salary, benefits, company name or location; do not use clichés ("ambiente giovane e dinamico") or discriminatory requirements (age, gender, nationality).
    Use only the details given below: when one is "Not specified", do not invent it and keep that part general.
    Write only the description text in Italian. Do not include JSON, markdown, or any formatting - just the plain description text.

    Position:
    - Title: ${sanitizedTitle}
    - Experience level: ${sanitizedExperience}
    - Technical skills: ${sanitizedSkills}
    - Soft skills: ${sanitizedSoftSkills}
    - Contract type: ${sanitizedContract}
    ${sanitizedCurrentDescription ? `- Current description (improve it, keep its facts): ${sanitizedCurrentDescription}` : ""}
    ${sanitizedInstructions ? `- Additional instructions: ${sanitizedInstructions}` : ""}
  `;
}
