import type { UIMessage } from "ai";

/**
 * Metadata `/api/assistant` attaches to each assistant reply: the model that
 * answered and, when it is not the primary one, why the primary was skipped.
 */
export type AssistantMessageMetadata = {
  modelId: string;
  fallbackReason: string | null;
};

export type AssistantUIMessage = UIMessage<AssistantMessageMetadata>;

const MODEL_LABELS: Record<string, string> = {
  "reflection/beam-contributor": "Beam 1.0 · Vercel AI Gateway",
  "openai/gpt-oss-120b": "GPT-OSS 120B · Groq",
  "openai/gpt-oss-20b": "GPT-OSS 20B · Groq",
  "qwen/qwen3.8-27b": "Qwen3.8 27B · Groq",
};

export function assistantModelLabel(modelId: string): string {
  return MODEL_LABELS[modelId] ?? modelId;
}
