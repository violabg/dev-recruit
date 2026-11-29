"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BrainCircuit, Loader2 } from "lucide-react";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { LLMModelSelect } from "@/components/ui/llm-model-select";
import { ExerciseGenerationFields } from "./exercise-generation-fields";
import { generateNewExerciseAction } from "@/lib/actions/exercises";
import {
  exerciseGenerationDefaults,
  exerciseGenerationFormSchema,
  type FlexibleQuestion,
  type ExerciseGenerationFormData,
} from "@/lib/schemas";
import { DEFAULT_GENERATION_MODEL } from "@/lib/services/ai/models";
import { unwrap, errorMessage } from "@/lib/utils/action-result";
import { toast } from "sonner";

/** A generated exercise that has NOT been saved: the editor decides what to keep. */
export type GeneratedExercise = {
  title: string;
  timeLimit: number | null;
  questions: FlexibleQuestion[];
};

type ExerciseGenerationFormProps = {
  position: {
    id: string;
    title: string;
    experienceLevel: string;
  };
  onCancel: () => void;
  onGenerated: (exercise: GeneratedExercise) => void;
};

/**
 * Collects the generation parameters and asks the AI for an exercise.
 * It never saves: the result is handed to the exercise editor as unsaved changes.
 */
export function ExerciseGenerationForm({
  position,
  onCancel,
  onGenerated,
}: ExerciseGenerationFormProps) {
  const [isPending, startTransition] = useTransition();

  const form = useForm<ExerciseGenerationFormData>({
    resolver: zodResolver(exerciseGenerationFormSchema),
    defaultValues: {
      ...exerciseGenerationDefaults(position),
      specificModel: DEFAULT_GENERATION_MODEL,
    },
  });

  const { control, handleSubmit } = form;

  function onSubmit(values: ExerciseGenerationFormData) {
    startTransition(async () => {
      try {
        const exerciseData = unwrap(
          await generateNewExerciseAction({
          positionId: position.id,
          exerciseTitle: values.exerciseTitle,
          questionCount: values.questionCount,
          difficulty: values.difficulty,
          includeMultipleChoice: values.includeMultipleChoice,
          includeOpenQuestions: values.includeOpenQuestions,
          includeCodeSnippets: values.includeCodeSnippets,
          includeBehavioralScenarios: values.includeBehavioralScenarios,
          instructions: values.instructions || undefined,
          specificModel: values.specificModel,
          }),
        );

        if (!exerciseData.questions.length) {
          throw new Error("L'AI non ha generato alcuna domanda");
        }

        onGenerated({
          title: values.exerciseTitle,
          timeLimit: values.enableTimeLimit ? values.timeLimit : null,
          questions: exerciseData.questions,
        });
      } catch (error: unknown) {
        toast.error("Errore", {
          description: errorMessage(
            error,
            "Si è verificato un errore durante la generazione dell'esercizio",
          ),
        });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      <ExerciseGenerationFields control={control} />

      <Field>
        <FieldLabel className="font-bold">Modello LLM</FieldLabel>
        <FieldContent>
          <Controller
            control={control}
            name="specificModel"
            render={({ field, fieldState }) => (
              <>
                <LLMModelSelect
                  value={field.value || DEFAULT_GENERATION_MODEL}
                  onValueChange={field.onChange}
                />
                {fieldState.error && <FieldError errors={[fieldState.error]} />}
              </>
            )}
          />
        </FieldContent>
        <FieldDescription>
          Seleziona il modello LLM per la generazione dell&apos;esercizio.
          <strong> Versatile</strong> è raccomandato per la qualità migliore.
        </FieldDescription>
      </Field>

      <div className="flex gap-4">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
        >
          Annulla
        </Button>
        <Button type="submit" disabled={isPending} size="sm">
          {isPending ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Generazione in corso...
            </>
          ) : (
            <>
              <BrainCircuit className="mr-1 size-4" />
              Genera esercizio
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
