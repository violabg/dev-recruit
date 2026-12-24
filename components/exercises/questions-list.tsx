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
  skillSuggestions?: readonly string[];
};

/**
 * Accordion value of each question, by useFieldArray id. The accordion writes
 * it into DOM ids, and the useFieldArray id is random: the server and the
 * browser would render different HTML. The database id is the same on both; a
 * question without one, or added twice, exists only in the browser and keeps
 * its useFieldArray id.
 */
function accordionValuesOf(fields: Array<Question & { id: string }>) {
  const used = new Set<string>();
  const values = new Map<string, string>();
  for (const field of fields) {
    const value =
      field.dbId && !used.has(field.dbId) ? field.dbId : field.id;
    used.add(value);
    values.set(field.id, value);
  }
  return values;
}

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

  const accordionValues = accordionValuesOf(fields);
  const expandedValues = fields
    .filter((field) => expandedQuestions.has(field.id))
    .map((field) => accordionValues.get(field.id)!);

  return (
    <Accordion
      multiple
      value={expandedValues}
      onValueChange={(next) => {
        const nextSet = new Set(next);
        for (const [id, value] of accordionValues) {
          if (nextSet.has(value) !== expandedQuestions.has(id)) {
            onToggleExpansion(id);
          }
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
            accordionValue={accordionValues.get(field.id)!}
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
