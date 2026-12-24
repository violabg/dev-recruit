"use client";

import {
  AdminFormCard,
  useCorrection,
} from "@/components/admin/admin-form-card";
import {
  ADVANCE_OPINION_LABEL,
  EXERCISE_OUTCOME_LABEL,
} from "@/lib/presentation/session";
import { ADVANCE_OPINION_VALUES } from "@/lib/schemas/session";
import {
  SelectField,
  SwitchField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import { adminUpdateFeedbackAction } from "@/lib/actions/admin/entities";
import {
  adminFeedbackFormSchema,
  type AdminFeedbackFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";

/** Admin edit of a session feedback; reopening returns it to draft. */
export function FeedbackAdminForm({
  feedback,
}: {
  feedback: {
    id: string;
    opinion: AdminFeedbackFormData["opinion"];
    notes: string | null;
    exerciseOutcome: AdminFeedbackFormData["exerciseOutcome"];
    status: string;
  };
}) {
  const { correct, formProps } = useCorrection();
  const form = useForm<
    z.input<typeof adminFeedbackFormSchema>,
    unknown,
    AdminFeedbackFormData
  >({
    resolver: zodResolver(adminFeedbackFormSchema),
    values: {
      opinion: feedback.opinion,
      notes: feedback.notes,
      exerciseOutcome: feedback.exerciseOutcome,
      reopen: false,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    correct(
      (reason) => adminUpdateFeedbackAction(feedback.id, values, reason),
      "Riscontri aggiornati",
    );
  });

  return (
    <AdminFormCard title="Riscontri" onSubmit={onSubmit} {...formProps}>
      <SelectField
        control={form.control}
        name="opinion"
        label="Andresti avanti con questa persona?"
        options={[
          { value: "", label: "Nessuna risposta" },
          ...ADVANCE_OPINION_VALUES.map((value) => ({
            value,
            label: ADVANCE_OPINION_LABEL[value],
          })),
        ]}
        onValueChange={(value) =>
          form.setValue("opinion", (value || null) as never, {
            shouldDirty: true,
          })
        }
      />
      <TextareaField
        control={form.control}
        name="notes"
        label="Note"
        maxLength={8000}
      />
      <SelectField
        control={form.control}
        name="exerciseOutcome"
        label="Esito dell'esercizio"
        options={[
          { value: "", label: "Nessuno" },
          ...(["positive", "partial", "negative", "not_taken"] as const).map(
            (value) => ({
              value,
              label: EXERCISE_OUTCOME_LABEL[value],
            }),
          ),
        ]}
        onValueChange={(value) =>
          form.setValue("exerciseOutcome", (value || null) as never, {
            shouldDirty: true,
          })
        }
      />
      {feedback.status === "submitted" && (
        <SwitchField
          control={form.control}
          name="reopen"
          label="Riapri i riscontri"
          description="Tornano in bozza e si possono modificare nell'area di lavoro"
        />
      )}
    </AdminFormCard>
  );
}
