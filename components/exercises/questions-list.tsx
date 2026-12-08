"use client";

import { questionSchemas } from "@/lib/schemas";
import { UseFormReturn, useWatch } from "react-hook-form";
import * as z from "zod";
import { EditExerciseFormData } from "../../hooks/use-edit-exercise-form";
import { QuestionTypeFilter } from "../../hooks/use-question-management";
import { QuestionItem } from "./question-item";

type Question = z.infer<typeof questionSchemas.flexible>;

type QuestionsListProps = {
  exerciseId?: string;
  filteredQuestions: Array<Question & { id: string }>;
  fields: Array<Question & { id: string }>;
  expandedQuestions: Set<string>;
  questionTypeFilter: QuestionTypeFilter;
  form: UseFormReturn<EditExerciseFormData>;
  onToggleExpansion: (questionId: string) => void;
  onRegenerate: (index: number) => void;
  onRemove: (index: number) => void;
  aiLoading: boolean;
  hasQuestionChanges: (index: number) => boolean;
  languageOptions?: React.ReactNode;
  skillSuggestions?: string[];
};

export const QuestionsList = ({
  exerciseId,
  filteredQuestions,
  fields,
  expandedQuestions,
  questionTypeFilter,
  form,
  onToggleExpansion,
  onRegenerate,
  onRemove,
  aiLoading,
  hasQuestionChanges,
  languageOptions,
  skillSuggestions,
}: QuestionsListProps) => {
  // Re-render when any question changes (fine-grained subscription)
  useWatch({ control: form.control, name: "questions" });

  if (filteredQuestions.length === 0) {
    return (
      <div className="py-8 text-muted-foreground text-center">
        {questionTypeFilter === "all"
          ? "Nessuna domanda presente. Aggiungi la prima domanda usando i pulsanti sopra."
          : `Nessuna domanda di tipo "${questionTypeFilter}" trovata.`}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {filteredQuestions.map((field) => {
        const actualIndex = fields.findIndex((f) => f.id === field.id);
        const isExpanded = expandedQuestions.has(field.id);

        return (
          <QuestionItem
            key={field.id}
            exerciseId={exerciseId}
            field={field}
            actualIndex={actualIndex}
            isExpanded={isExpanded}
            form={form}
            onToggleExpansion={onToggleExpansion}
            onRegenerate={onRegenerate}
            onRemove={onRemove}
            aiLoading={aiLoading}
            hasQuestionChanges={hasQuestionChanges(actualIndex)}
            languageOptions={languageOptions}
            skillSuggestions={skillSuggestions}
          />
        );
      })}
    </div>
  );
};
