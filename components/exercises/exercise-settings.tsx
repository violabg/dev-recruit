"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, NumberField } from "@/components/ui/rhf-inputs";
import { Sparkles } from "lucide-react";
import { UseFormReturn } from "react-hook-form";
import { EditExerciseFormData } from "../../hooks/use-edit-exercise-form";

type ExerciseSettingsProps = {
  form: UseFormReturn<EditExerciseFormData>;
  onGenerateFullExercise: () => void;
  aiLoading: boolean;
};

export const ExerciseSettings = ({
  form,
  onGenerateFullExercise,
  aiLoading,
}: ExerciseSettingsProps) => {
  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <div>
            <CardTitle>Impostazioni dell&apos;esercizio</CardTitle>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <InputField
          control={form.control}
          name="title"
          label="Titolo dell'esercizio"
          placeholder="Inserisci il titolo dell'esercizio"
          maxLength={200}
        />
        <NumberField
          control={form.control}
          name="timeLimit"
          label="Limite di Tempo (minuti)"
          placeholder="Lascia vuoto per nessun limite"
          min={1}
          max={180}
          emptyValue={null}
        />
        <div className="pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onGenerateFullExercise}
            disabled={aiLoading}
          >
            <Sparkles className="mr-2 size-4 text-primary" />
            Genera un nuovo esercizio con AI
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
