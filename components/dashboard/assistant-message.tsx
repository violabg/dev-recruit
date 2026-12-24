"use client";

import { AssistantMarkdown } from "@/components/dashboard/assistant-markdown";
import { AssistantPlanCard } from "@/components/dashboard/assistant-plan-card";
import { AssistantReasoning } from "@/components/dashboard/assistant-reasoning";
import { AssistantToolStep } from "@/components/dashboard/assistant-tool-step";
import {
  assistantModelLabel,
  type AssistantUIMessage,
} from "@/lib/assistant/message-metadata";
import { toolLabel, toolNameOf } from "@/lib/assistant/tool-label";
import { ASSISTANT_PLAN_TOOL_NAME } from "@/lib/assistant/tool-names";
import { assistantPlanSchema } from "@/lib/schemas/assistant-plan";

/** One message of the conversation: its text, reasoning, tool steps and plans */
export function AssistantMessage({
  message,
  isBusy,
}: {
  message: AssistantUIMessage;
  isBusy: boolean;
}) {
  const isUser = message.role === "user";
  return (
    <div
      className={
        isUser
          ? "ml-8 self-end rounded-xl bg-primary px-3 py-2 text-xs text-primary-foreground whitespace-pre-wrap"
          : "mr-4 self-start flex flex-col gap-1.5 max-w-full"
      }
    >
      {message.parts.map((part, idx) => {
        if (part.type === "text") {
          const display = part.text;
          if (!display.trim()) return null;
          return isUser ? (
            <span key={idx}>{display}</span>
          ) : (
            <div
              key={idx}
              className="rounded-xl border bg-card px-3 py-2 text-xs text-foreground leading-relaxed"
            >
              <AssistantMarkdown content={display} />
            </div>
          );
        }

        if (part.type === "reasoning") {
          if (!part.text.trim()) return null;
          return (
            <AssistantReasoning
              key={idx}
              text={part.text}
              streaming={part.state === "streaming" && isBusy}
            />
          );
        }

        const toolName = toolNameOf(part);
        if (toolName) {
          const toolPart = part as {
            toolCallId?: string;
            state?: string;
            input?: unknown;
            output?: unknown;
            errorText?: string;
          };
          if (
            toolName === ASSISTANT_PLAN_TOOL_NAME &&
            toolPart.state === "output-available" &&
            toolPart.output &&
            typeof toolPart.output === "object" &&
            "plan" in toolPart.output
          ) {
            const parsedPlan = assistantPlanSchema.safeParse(
              (toolPart.output as { plan: unknown }).plan,
            );
            if (parsedPlan.success) {
              return (
                <AssistantPlanCard
                  key={toolPart.toolCallId ?? idx}
                  plan={parsedPlan.data}
                />
              );
            }
          }
          return (
            <AssistantToolStep
              key={idx}
              name={toolName}
              label={toolLabel(toolName)}
              state={toolPart.state}
              input={toolPart.input}
              output={toolPart.output}
              errorText={toolPart.errorText}
            />
          );
        }

        return null;
      })}
      {!isUser && message.metadata && (
        <p
          className={
            message.metadata.fallbackReason
              ? "text-[10px] text-amber-600 dark:text-amber-400"
              : "text-[10px] text-muted-foreground"
          }
        >
          {assistantModelLabel(message.metadata.modelId)}
          {message.metadata.fallbackReason &&
            ` · modello di riserva: ${message.metadata.fallbackReason}`}
        </p>
      )}
    </div>
  );
}
