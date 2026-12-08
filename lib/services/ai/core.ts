/**
 * AI Exercise Service - Core
 *
 * Exercise and question generation. Model choice, retry, timeout and fallback
 * live in ./generate; this module only supplies prompts and schemas.
 */

import {
  aiExerciseGenerationSchema,
  convertToStrictQuestions,
  FlexibleQuestion,
  Question,
  questionSchemas,
  type AiQuestionType,
} from "../../schemas";
import { aiLogger } from "../logger";
import { generateStructured } from "./generate";
import { questionOutputSchema, exerciseOutputSchema } from "./question-output";
import {
  buildQuestionPrompts,
  buildExercisePrompt,
  buildExerciseSystemPrompt,
} from "./prompts";
import {
  AIErrorCode,
  AIGenerationConfig,
  AIGenerationError,
  DEFAULT_CONFIG,
  GenerateQuestionParams,
  GenerateExerciseParams,
} from "./types";

/**
 * Shuffle the options of a generated multiple choice question and move
 * correctAnswer with them: models put the right option first far more often
 * than chance. Other question types are returned unchanged.
 */
export function shuffleOptions<
  T extends { type: string; options?: string[]; correctAnswer?: number },
>(question: T, random: () => number = Math.random): T {
  const { options, correctAnswer } = question;
  if (
    question.type !== "multiple_choice" ||
    !options ||
    options.length < 2 ||
    correctAnswer === undefined ||
    correctAnswer < 0 ||
    correctAnswer >= options.length
  ) {
    return question;
  }

  const order = options.map((_, index) => index);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  return {
    ...question,
    options: order.map((index) => options[index]),
    correctAnswer: order.indexOf(correctAnswer),
  };
}

/**
 * Rounds of exercise generation: the first request plus the top-ups of a short
 * answer. The model may stop before the requested count (see `generateExercise`).
 */
const MAX_EXERCISE_ROUNDS = 3;

/**
 * Completion budget of one exercise generation: reasoning tokens plus the
 * longest exercise (20 questions with code snippets).
 */
const EXERCISE_MAX_OUTPUT_TOKENS = 16000;

/** Completion budget of one question: reasoning plus the longest question. */
const QUESTION_MAX_OUTPUT_TOKENS = 4000;

/** Comparison key of a question text, to spot repeated questions. */
const questionKey = (text: string) => text.trim().toLowerCase();

export class AIExerciseService {
  private config: AIGenerationConfig;

  constructor(config: Partial<AIGenerationConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async generateExercise(
    params: GenerateExerciseParams,
  ): Promise<{ questions: Question[] }> {
    const types = [
      params.includeMultipleChoice && "multiple_choice",
      params.includeOpenQuestions && "open_question",
      params.includeCodeSnippets && "code_snippet",
      params.includeBehavioralScenarios && "behavioral_scenario",
    ].filter((type): type is AiQuestionType => Boolean(type));

    const questions: FlexibleQuestion[] = [];
    const asked = new Set<string>();

    // The model can answer with fewer questions than requested (it runs out
    // of output tokens, or it stops early): ask again for the missing ones,
    // listing what was already generated so the new questions cover
    // different concepts.
    for (let round = 0; round < MAX_EXERCISE_ROUNDS; round++) {
      const missing = params.questionCount - questions.length;
      if (missing <= 0) break;

      const request: GenerateExerciseParams = {
        ...params,
        questionCount: missing,
        previousQuestions: [
          ...(params.previousQuestions ?? []),
          ...questions.map((question) => ({ question: question.question })),
        ],
      };

      const output = await generateStructured({
        task: "exercise_generation",
        schema: aiExerciseGenerationSchema,
        outputSchema: exerciseOutputSchema(types),
        system: buildExerciseSystemPrompt(),
        prompt: buildExercisePrompt(request),
        specificModel: params.specificModel,
        temperature: 0.7,
        maxOutputTokens: EXERCISE_MAX_OUTPUT_TOKENS,
        config: this.config,
      });

      if (!output.questions || !output.title) {
        throw new AIGenerationError(
          "Invalid response structure from AI model",
          AIErrorCode.INVALID_RESPONSE,
          { output },
        );
      }

      const generated: FlexibleQuestion[] = output.questions.map((question) =>
        shuffleOptions(question),
      );

      // Repeated questions do not bring the exercise closer to the count: a
      // round that adds none is the last one.
      const added = generated.filter(({ question }) => {
        const key = questionKey(question);
        if (asked.has(key)) return false;
        asked.add(key);
        return true;
      });
      if (added.length === 0) break;
      questions.push(...added);
    }

    if (questions.length < params.questionCount) {
      aiLogger.warn("Exercise generated with fewer questions than requested", {
        requested: params.questionCount,
        generated: questions.length,
      });
    }

    return {
      questions: convertToStrictQuestions(
        questions.slice(0, params.questionCount),
      ),
    };
  }

  async generateQuestion(params: GenerateQuestionParams): Promise<Question> {
    const { systemPrompt, userPrompt } = buildQuestionPrompts(params);

    const output = await generateStructured({
      task: "question_generation",
      schema: questionSchemas.flexible,
      outputSchema: questionOutputSchema([params.type]),
      system: systemPrompt,
      prompt: userPrompt,
      specificModel: params.specificModel,
      temperature: 0.7,
      maxOutputTokens: QUESTION_MAX_OUTPUT_TOKENS,
      config: this.config,
    });

    if (!output.question) {
      throw new AIGenerationError(
        "No question generated in response",
        AIErrorCode.INVALID_RESPONSE,
        { output },
      );
    }

    return convertToStrictQuestions([shuffleOptions(output)])[0];
  }
}

// Export a singleton instance for use throughout the application
export const aiExerciseService = new AIExerciseService();
