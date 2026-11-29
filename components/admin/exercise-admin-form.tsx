"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField } from "@/components/ui/rhf-inputs";
import { adminUpdateExerciseAction } from "@/lib/actions/admin/entities";
import {
  adminExerciseFormSchema,
  type AdminExerciseFormData,
} from "@/lib/schemas/admin";
import { errorMessage, GENERIC_ERROR } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

type ExerciseFormValues = {
  title: string;
  timeLimit: number | null;
};

/** Title and time limit of an exercise. Its questions are written by the editor. */
export function ExerciseAdminForm({
  exercise,
}: {
  exercise: { id: string; title: string; timeLimit: number | null };
}) {
  const [isPending, startTransition] = useTransition();

  const form = useForm<ExerciseFormValues>({
    resolver: zodResolver(adminExerciseFormSchema) as never,
    values: {
      title: exercise.title,
      timeLimit: exercise.timeLimit,
    },
  });

  const onSubmit = (values: ExerciseFormValues) => {
    const payload: AdminExerciseFormData = {
      title: values.title,
      timeLimit:
        values.timeLimit === null || Number.isNaN(values.timeLimit)
          ? null
          : values.timeLimit,
    };

    startTransition(async () => {
      try {
        const result = await adminUpdateExerciseAction(exercise.id, payload);

        if (!result.success) {
          toast.error(errorMessage(result.error));
          return;
        }

        toast.success("Esercizio aggiornato");
      } catch {
        toast.error(GENERIC_ERROR);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dati dell&apos;esercizio</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
          noValidate
        >
          <InputField
            control={form.control}
            name="title"
            label="Titolo"
            disabled={isPending}
            required
          />
          <InputField
            control={form.control}
            name="timeLimit"
            label="Limite di tempo (minuti)"
            type="number"
            min={1}
            max={480}
            placeholder="Lascia vuoto per nessun limite"
            disabled={isPending}
            onChange={(event) =>
              form.setValue(
                "timeLimit",
                Number.isNaN(event.currentTarget.valueAsNumber)
                  ? null
                  : event.currentTarget.valueAsNumber,
                { shouldDirty: true },
              )
            }
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
