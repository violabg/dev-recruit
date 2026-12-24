"use client";

import {
  AdminFormCard,
  useCorrection,
} from "@/components/admin/admin-form-card";
import { InputField, NumberField } from "@/components/ui/rhf-inputs";
import { adminUpdateExerciseAction } from "@/lib/actions/admin/entities";
import {
  adminExerciseFormSchema,
  type AdminExerciseFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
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
  const { correct, formProps, isPending } = useCorrection();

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

    correct(
      (reason) => adminUpdateExerciseAction(exercise.id, payload, reason),
      "Esercizio aggiornato",
    );
  };

  return (
    <AdminFormCard
      title="Dati dell'esercizio"
      onSubmit={form.handleSubmit(onSubmit)}
      {...formProps}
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
    </AdminFormCard>
  );
}
