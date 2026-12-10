"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LLM_MODELS } from "@/lib/services/ai/models";

// Vercel AI Gateway models (primary + manual choices) + Groq free-plan fallback models
const llmModelOptions = [
  {
    value: LLM_MODELS.BEAM_CONTRIBUTOR,
    label: "✨ Beam 1.0 (Vercel AI Gateway · Raccomandato)",
  },
  {
    value: LLM_MODELS.NEMOTRON_3_5_SUPER_VL,
    label: "⚡ Nemotron 3.5 Super (Vercel AI Gateway · Veloce)",
  },
  {
    value: LLM_MODELS.ERGO_1_0,
    label: "🔬 Amazon Ergo 1.0 (Vercel AI Gateway · Ragionamento)",
  },
  {
    value: LLM_MODELS.GPT_OSS_120B,
    label: "🧠 GPT-OSS 120B (Groq · Fallback)",
  },
  {
    value: LLM_MODELS.GPT_OSS_20B,
    label: "⚡ GPT-OSS 20B (Groq · Veloce)",
  },
  {
    value: LLM_MODELS.QWEN3_8_27B,
    label: "🌍 Qwen3.8 27B (Groq · Anteprima)",
  },
];

// Guard against two LLM_MODELS keys pointing at the same model id
// (duplicate <SelectItem> values/keys): keep the first occurrence.
const uniqueModelOptions = llmModelOptions.filter(
  (option, index, all) =>
    all.findIndex((o) => o.value === option.value) === index,
);

type LLMModelSelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
};

export const LLMModelSelect = ({
  value,
  onValueChange,
  placeholder,
  className,
}: LLMModelSelectProps) => {
  const options = placeholder
    ? [
        {
          value: "",
          label: placeholder,
        },
        ...uniqueModelOptions,
      ]
    : uniqueModelOptions;
  return (
    <Select
      items={options}
      value={value}
      onValueChange={(value) => onValueChange(value || "")}
    >
      <SelectTrigger className={className}>
        <SelectValue className="truncate" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
