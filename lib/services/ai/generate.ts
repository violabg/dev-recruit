/**
 * AI generation: the one place that talks to the model provider.
 *
 * Owns model choice, the dev-tools middleware, retry, timeout and the
 * fallback chain, so every caller gets the same failure policy:
 *   1. the primary model, retried with exponential backoff;
 *   2. then each fallback model once.
 * Each attempt is bounded by the configured timeout.
 *
 * Output mode: strict structured outputs (the model is constrained to the
 * JSON schema, see ./strict-schema). When the provider rejects the request
 * (HTTP 400), the same model is asked once more in JSON mode, where the
 * prompt alone describes the shape. A rejected *generation* (the constrained
 * decoder produces invalid JSON now and then on long outputs) is retried
 * once in strict mode first: the schema is fine and JSON mode is slower.
 */

import { groq } from "@ai-sdk/groq";
import {
  APICallError,
  gateway,
  generateText,
  NoObjectGeneratedError,
  Output,
  streamText,
  wrapLanguageModel,
} from "ai";
import type { z } from "zod";
import { isDevelopment } from "../../utils";
import { aiLogger } from "../logger";
import {
  FALLBACK_MODELS,
  getModelProvider,
  getOptimalModel,
  type LLMTaskType,
} from "./models";
import { withRetry, withTimeout } from "./retry";
import { strictOutputSchema } from "./strict-schema";
import {
  AIErrorCode,
  AIGenerationConfig,
  AIGenerationError,
  DEFAULT_CONFIG,
} from "./types";

const GATEWAY_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
let gatewayCooldownUntil = 0;

function isGatewayConfigured(): boolean {
  return Boolean(
    process.env.AI_GATEWAY_API_KEY?.trim() ||
      process.env.VERCEL_OIDC_TOKEN?.trim(),
  );
}

/**
 * Whether Vercel AI Gateway can be attempted right now (configured and not
 * in post-credit-exhaustion cooldown).
 */
export function isGatewayAvailable(): boolean {
  if (!isGatewayConfigured()) return false;
  return Date.now() >= gatewayCooldownUntil;
}

/**
 * Temporarily skip Vercel AI Gateway after a billing/credit or auth failure
 * so subsequent requests fall straight through to Groq without paying an
 * extra failing round-trip.
 */
export function markGatewayUnavailable(error?: unknown): void {
  gatewayCooldownUntil = Date.now() + GATEWAY_COOLDOWN_MS;
  aiLogger.warn(
    "Vercel AI Gateway unavailable (credits/auth), routing to Groq fallback",
    {
      cooldownMinutes: GATEWAY_COOLDOWN_MS / 60_000,
      error: error instanceof Error ? error.message : String(error ?? ""),
    },
  );
}

/** Reset the in-memory Gateway cooldown (intended for tests). */
export function resetGatewayCooldown(): void {
  gatewayCooldownUntil = 0;
}

const CREDIT_OR_AUTH_MESSAGE_PATTERNS = [
  "insufficient credit",
  "insufficient fund",
  "free credit",
  "credits exhausted",
  "credit balance",
  "out of credits",
  "payment required",
  "spend limit",
  "add a credit card",
  "quota exceeded",
  "billing",
  "free tier users do not have access",
];

function extractErrorStatusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  if (
    "statusCode" in error &&
    typeof (error as { statusCode?: unknown }).statusCode === "number"
  ) {
    return (error as { statusCode: number }).statusCode;
  }
  return undefined;
}

/**
 * Detects Vercel AI Gateway billing/credit exhaustion and authentication
 * errors so we fail over immediately to Groq instead of retrying.
 */
export function isGatewayCreditOrAuthError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth++) {
    const statusCode = extractErrorStatusCode(current);
    if (statusCode === 401 || statusCode === 402 || statusCode === 403) {
      return true;
    }

    if (typeof current === "object" && current !== null) {
      const name =
        "name" in current && typeof current.name === "string"
          ? current.name
          : "";
      const type =
        "type" in current && typeof current.type === "string"
          ? current.type
          : "";
      if (
        name === "GatewayAuthenticationError" ||
        name === "GatewayForbiddenError" ||
        type === "authentication_error" ||
        type === "forbidden"
      ) {
        return true;
      }

      const message =
        "message" in current && typeof current.message === "string"
          ? current.message.toLowerCase()
          : "";
      if (
        CREDIT_OR_AUTH_MESSAGE_PATTERNS.some((pattern) =>
          message.includes(pattern),
        )
      ) {
        return true;
      }

      current = "cause" in current ? current.cause : undefined;
    } else {
      break;
    }
  }
  return false;
}

function isNonRetryableModelError(error: unknown): boolean {
  if (isGatewayCreditOrAuthError(error)) return true;
  const statusCode = extractErrorStatusCode(error);
  if (statusCode === 404) return true;
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "GatewayModelNotFoundError"
  ) {
    return true;
  }
  return false;
}

/**
 * Build the deduplicated model list to try for a request.
 * When Vercel AI Gateway is unconfigured or in cooldown, Gateway models are
 * skipped automatically so requests go straight to the Groq fallback chain.
 */
export function resolveModelChain(
  primary: string,
  fallbackModels: readonly string[] = FALLBACK_MODELS,
): string[] {
  const deduped = [
    primary,
    ...fallbackModels.filter((modelId) => modelId !== primary),
  ];

  if (isGatewayAvailable()) {
    return deduped;
  }

  const nonGateway = deduped.filter(
    (modelId) => getModelProvider(modelId) !== "gateway",
  );
  return nonGateway.length > 0 ? nonGateway : deduped;
}

/**
 * Resolve a model id to its backing provider model (Vercel AI Gateway or
 * Groq), wrapped with the AI SDK dev tools in development.
 */
export async function getLanguageModel(modelId: string) {
  const model =
    getModelProvider(modelId) === "gateway"
      ? gateway(modelId)
      : groq(modelId);
  if (!isDevelopment) return model;

  const { devToolsMiddleware } = await import("@ai-sdk/devtools");
  return wrapLanguageModel({ model, middleware: devToolsMiddleware() });
}

export type GenerateStructuredParams<TSchema extends z.ZodType> = {
  /** Selects the default model for the job */
  task: LLMTaskType;
  /** Validates the model output (with every check of the schema) */
  schema: TSchema;
  /**
   * Shape sent to the model in strict mode, when it must be narrower than
   * `schema` (for example one variant per question type). Defaults to
   * `schema`.
   */
  outputSchema?: z.ZodType;
  system: string;
  prompt: string;
  /** Overrides the task's default model (it still falls back on failure) */
  specificModel?: string;
  /**
   * Completion budget of one attempt. Without it the provider applies its
   * own default, which reasoning tokens can use up before the answer is
   * written (a long exercise comes back cut in half).
   */
  maxOutputTokens?: number;
  temperature?: number;
  /** Fixed seed for reproducible output (evaluations) */
  seed?: number;
  config?: Partial<AIGenerationConfig>;
};

type OutputMode = "strict" | "json";

async function requestOnce<TSchema extends z.ZodType>(
  modelId: string,
  params: GenerateStructuredParams<TSchema>,
  mode: OutputMode,
  maxOutputTokens: number,
): Promise<z.infer<TSchema>> {
  const isGroq = getModelProvider(modelId) === "groq";
  const { output } = await generateText({
    model: await getLanguageModel(modelId),
    prompt: params.prompt,
    system: params.system,
    output:
      mode === "strict"
        ? Output.object({
            schema: strictOutputSchema(params.schema, params.outputSchema),
          })
        : Output.object({ schema: params.schema }),
    temperature: params.temperature ?? 0.7,
    maxOutputTokens,
    ...(params.seed !== undefined && { seed: params.seed }),
    ...(isGroq && {
      providerOptions: {
        groq:
          mode === "strict"
            ? { structuredOutputs: true, strictJsonSchema: true }
            : { structuredOutputs: false },
      },
    }),
  });

  if (!output) {
    throw new AIGenerationError(
      "Invalid response structure from AI model",
      AIErrorCode.INVALID_RESPONSE,
      { modelId },
    );
  }

  return output as z.infer<TSchema>;
}

/**
 * The provider rejected the generated JSON itself (the constrained decoder
 * can drop a brace on long arrays), not the schema. Only this error is worth
 * a second strict attempt: a schema the provider refuses would fail again.
 */
function isInvalidGeneratedJson(error: unknown): boolean {
  if (APICallError.isInstance(error) && error.responseBody) {
    try {
      const body = JSON.parse(error.responseBody) as {
        error?: { code?: string };
      };
      return body.error?.code === "json_validate_failed";
    } catch {
      return error.message.includes("Failed to generate JSON");
    }
  }
  return (
    error instanceof Error && error.message.includes("Failed to generate JSON")
  );
}

function isBadRequestError(error: unknown): boolean {
  return (
    (APICallError.isInstance(error) && error.statusCode === 400) ||
    extractErrorStatusCode(error) === 400
  );
}

async function generateOnce<TSchema extends z.ZodType>(
  modelId: string,
  params: GenerateStructuredParams<TSchema>,
  maxOutputTokens: number,
): Promise<z.infer<TSchema>> {
  const fallbackToJson = (failure: unknown) => {
    aiLogger.warn("Strict structured output refused, retrying in JSON mode", {
      task: params.task,
      modelId,
      error: failure instanceof Error ? failure.message : String(failure),
    });
    return requestOnce(modelId, params, "json", maxOutputTokens);
  };

  try {
    try {
      return await requestOnce(modelId, params, "strict", maxOutputTokens);
    } catch (error) {
      if (!isBadRequestError(error)) {
        throw error;
      }

      // Long constrained generations fail now and then: retry strict mode
      // once, it usually succeeds, instead of paying the JSON-mode fallback
      // (slower and without the schema)
      if (isInvalidGeneratedJson(error)) {
        try {
          return await requestOnce(
            modelId,
            params,
            "strict",
            maxOutputTokens,
          );
        } catch (retryError) {
          if (isBadRequestError(retryError)) {
            return await fallbackToJson(retryError);
          }
          throw retryError;
        }
      }

      return await fallbackToJson(error);
    }
  } catch (error) {
    if (error instanceof NoObjectGeneratedError) {
      throw new AIGenerationError(
        "AI model failed to generate a valid structure",
        AIErrorCode.GENERATION_FAILED,
        { originalError: error.message, modelId },
      );
    }
    throw error;
  }
}

/**
 * Generate an object matching `schema`.
 * Throws AIGenerationError when the primary model and every fallback fail.
 */
export async function generateStructured<TSchema extends z.ZodType>(
  params: GenerateStructuredParams<TSchema>,
): Promise<z.infer<TSchema>> {
  const config = { ...DEFAULT_CONFIG, ...params.config };
  const maxOutputTokens = params.maxOutputTokens ?? config.maxOutputTokens;
  const primary = getOptimalModel(params.task, params.specificModel);
  const modelIds = resolveModelChain(primary, config.fallbackModels);

  let lastError: unknown;

  for (const [index, modelId] of modelIds.entries()) {
    const attempt = () => generateOnce(modelId, params, maxOutputTokens);
    try {
      return await withTimeout(
        index === 0
          ? withRetry(attempt, config, (err) => !isNonRetryableModelError(err))
          : attempt(),
        config.timeout,
      );
    } catch (error) {
      lastError = error;

      // Blocked content will be blocked on every model: do not fall back
      if (
        error instanceof AIGenerationError &&
        error.code === AIErrorCode.CONTENT_FILTERED
      ) {
        throw error;
      }

      if (
        getModelProvider(modelId) === "gateway" &&
        isGatewayCreditOrAuthError(error)
      ) {
        markGatewayUnavailable(error);
      }

      aiLogger.warn("AI generation failed, trying next model", {
        task: params.task,
        modelId,
        hasFallback: index < modelIds.length - 1,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (lastError instanceof AIGenerationError) {
    throw lastError;
  }

  throw new AIGenerationError(
    "All AI generation attempts failed",
    AIErrorCode.GENERATION_FAILED,
    {
      originalError:
        lastError instanceof Error ? lastError.message : String(lastError),
    },
  );
}

export type StreamTextWithFallbackParams<
  TSchema extends z.ZodType | undefined = undefined,
> = {
  task: LLMTaskType;
  prompt: string;
  system?: string;
  /**
   * Constrains the streamed text to this schema (strict structured output,
   * JSON mode when the provider rejects strict). The text stream still
   * carries the raw JSON as it is written; `output` is the validated object.
   */
  schema?: TSchema;
  specificModel?: string;
  temperature?: number;
  maxOutputTokens?: number;
  seed?: number;
  abortSignal?: AbortSignal;
  fallbackModels?: readonly string[];
};

export type StreamTextFallbackResult<
  TSchema extends z.ZodType | undefined = undefined,
> = {
  textStream: AsyncIterable<string>;
  toTextStreamResponse: (init?: ResponseInit) => Response;
} & (TSchema extends z.ZodType
  ? {
      /** The streamed output validated against the schema; rejects if it does not match */
      output: Promise<z.infer<TSchema>>;
    }
  : unknown);

function streamOutput(
  schema: z.ZodType | undefined,
  mode: OutputMode,
  isGroq: boolean,
) {
  if (!schema) return {};
  return {
    output:
      mode === "strict"
        ? Output.object({ schema: strictOutputSchema(schema) })
        : Output.object({ schema }),
    ...(isGroq && {
      providerOptions: {
        groq:
          mode === "strict"
            ? { structuredOutputs: true, strictJsonSchema: true }
            : { structuredOutputs: false },
      },
    }),
  };
}

/**
 * Stream text with automatic provider/model fallback.
 *
 * Waits for the first chunk before returning so provider failures (such as
 * exhausted Vercel AI Gateway credits or rate limits) switch to the Groq
 * fallback chain before any bytes are sent to the client. With a `schema`, a
 * model that rejects strict structured output (HTTP 400) is asked once more
 * in JSON mode before moving to the next model.
 */
export async function streamTextWithFallback<
  TSchema extends z.ZodType | undefined = undefined,
>(
  params: StreamTextWithFallbackParams<TSchema>,
): Promise<StreamTextFallbackResult<TSchema>> {
  const primary = getOptimalModel(params.task, params.specificModel);
  const modelIds = resolveModelChain(
    primary,
    params.fallbackModels ?? FALLBACK_MODELS,
  );
  const modes: OutputMode[] = params.schema ? ["strict", "json"] : ["strict"];

  let lastError: unknown;

  for (const [index, modelId] of modelIds.entries()) {
    const isGroq = getModelProvider(modelId) === "groq";

    for (const mode of modes) {
      let streamError: unknown = null;
      try {
        const model = await getLanguageModel(modelId);
        const result = streamText({
          model,
          prompt: params.prompt,
          ...(params.system !== undefined && { system: params.system }),
          ...streamOutput(params.schema, mode, isGroq),
          ...(params.temperature !== undefined && {
            temperature: params.temperature,
          }),
          ...(params.maxOutputTokens !== undefined && {
            maxOutputTokens: params.maxOutputTokens,
          }),
          ...(params.seed !== undefined && { seed: params.seed }),
          ...(params.abortSignal !== undefined && {
            abortSignal: params.abortSignal,
          }),
          maxRetries: index === 0 ? 1 : 0,
          onError: ({ error }) => {
            streamError = error;
          },
        });

        const iterator = result.textStream[Symbol.asyncIterator]();
        const first = await iterator.next();

        if (streamError) {
          throw streamError;
        }

        const textStream: AsyncIterable<string> = {
          async *[Symbol.asyncIterator]() {
            if (!first.done) {
              yield first.value;
              while (true) {
                const next = await iterator.next();
                if (next.done) break;
                yield next.value;
              }
            }
            if (streamError) {
              throw streamError;
            }
          },
        };

        const toTextStreamResponse = (init?: ResponseInit) => {
          const encoder = new TextEncoder();
          const body = new ReadableStream<Uint8Array>({
            async start(controller) {
              try {
                for await (const chunk of textStream) {
                  controller.enqueue(encoder.encode(chunk));
                }
                controller.close();
              } catch (err) {
                controller.error(err);
              }
            },
            async cancel() {
              await iterator.return?.();
            },
          });
          const headers = new Headers(init?.headers);
          if (!headers.has("Content-Type")) {
            headers.set("Content-Type", "text/plain; charset=utf-8");
          }
          return new Response(body, { ...init, headers });
        };

        if (!params.schema) {
          return {
            textStream,
            toTextStreamResponse,
          } as StreamTextFallbackResult<TSchema>;
        }

        const output = Promise.resolve(result.output as PromiseLike<unknown>);
        // A caller that never reads the output must not leave an unhandled rejection
        output.catch(() => {});
        return {
          textStream,
          toTextStreamResponse,
          output,
        } as unknown as StreamTextFallbackResult<TSchema>;
      } catch (error) {
        lastError = error;

        if (params.abortSignal?.aborted) {
          throw error;
        }

        if (mode === "strict" && params.schema && isBadRequestError(error)) {
          aiLogger.warn("Strict structured stream refused, retrying in JSON mode", {
            task: params.task,
            modelId,
            error: error instanceof Error ? error.message : String(error),
          });
          continue;
        }

        if (
          getModelProvider(modelId) === "gateway" &&
          isGatewayCreditOrAuthError(error)
        ) {
          markGatewayUnavailable(error);
        }

        aiLogger.warn("AI stream failed before output, trying next model", {
          task: params.task,
          modelId,
          hasFallback: index < modelIds.length - 1,
          error: error instanceof Error ? error.message : String(error),
        });
        break;
      }
    }
  }

  throw lastError ?? new Error("All AI stream attempts failed");
}

/**
 * User-facing (Italian) message for a failed AI generation.
 */
export function describeAIError(error: unknown): string {
  const message = error instanceof Error ? error.message.toLowerCase() : "";

  if (
    message.includes("rate limit") ||
    (error instanceof AIGenerationError &&
      (error.code === AIErrorCode.RATE_LIMITED ||
        error.code === AIErrorCode.QUOTA_EXCEEDED))
  ) {
    return "Limite di richieste raggiunto. Riprova tra qualche minuto.";
  }

  if (
    error instanceof AIGenerationError &&
    error.code === AIErrorCode.TIMEOUT
  ) {
    return "Il servizio AI non ha risposto in tempo. Riprova.";
  }

  return "Servizio AI temporaneamente non disponibile. Riprova più tardi.";
}
