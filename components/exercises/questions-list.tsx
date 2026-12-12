"use client";

import { Accordion } from "@/components/ui/accordion";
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

  const expandedValues = Array.from(expandedQuestions);

  return (
    <Accordion
      multiple
      value={expandedValues}
      onValueChange={(next) => {
        const nextSet = new Set(next);
        for (const id of expandedValues) {
          if (!nextSet.has(id)) onToggleExpansion(id);
        }
        for (const id of next) {
          if (!expandedQuestions.has(id)) onToggleExpansion(id);
        }
      }}
      className="gap-4"
    >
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
            onRegenerate={onRegenerate}
            onRemove={onRemove}
            aiLoading={aiLoading}
            hasQuestionChanges={hasQuestionChanges(actualIndex)}
            languageOptions={languageOptions}
            skillSuggestions={skillSuggestions}
          />
        );
      })}
    </Accordion>
  );
};
