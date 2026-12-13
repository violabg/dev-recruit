"use client";

import { useAction } from "@/hooks/use-action";
import { CorrectionReasonField } from "@/components/admin/correction-confirm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, NumberField } from "@/components/ui/rhf-inputs";
import { adminUpdateExerciseAction } from "@/lib/actions/admin/entities";
import {
  adminExerciseFormSchema,
  type AdminExerciseFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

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
  const { run, isPending } = useAction();
  const [reason, setReason] = useState("");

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

    run(() => adminUpdateExerciseAction(exercise.id, payload, reason), {

      success: "Esercizio aggiornato", onSuccess: () => setReason(""),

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
          <NumberField
            control={form.control}
            name="timeLimit"
            label="Limite di tempo (minuti)"
            min={1}
            max={480}
            placeholder="Lascia vuoto per nessun limite"
            disabled={isPending}
            emptyValue={null}
          />
          <CorrectionReasonField value={reason} onChange={setReason} />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending || !reason.trim()}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
