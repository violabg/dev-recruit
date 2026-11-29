"use client";

import { EXERCISE_OUTCOME_LABEL } from "@/components/sessions/session-presentation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, SwitchField, TextareaField } from "@/components/ui/rhf-inputs";
import { adminUpdateFeedbackAction } from "@/lib/actions/admin/entities";
import {
  adminFeedbackFormSchema,
  type AdminFeedbackFormData,
} from "@/lib/schemas/admin";
import { errorMessage } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

/** Admin edit of a session feedback; reopening returns it to draft. */
export function FeedbackAdminForm({
  feedback,
}: {
  feedback: {
    id: string;
    notes: string | null;
    exerciseOutcome: AdminFeedbackFormData["exerciseOutcome"];
    status: string;
  };
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<
    z.input<typeof adminFeedbackFormSchema>,
    unknown,
    AdminFeedbackFormData
  >({
    resolver: zodResolver(adminFeedbackFormSchema),
    values: {
      notes: feedback.notes,
      exerciseOutcome: feedback.exerciseOutcome,
      reopen: false,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await adminUpdateFeedbackAction(feedback.id, values);
      if (!result.success) {
        toast.error(errorMessage(result.error));
        return;
      }
      toast.success("Riscontri aggiornati");
    });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Riscontri</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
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
              ...(
                ["positive", "partial", "negative", "not_taken"] as const
              ).map((value) => ({
                value,
                label: EXERCISE_OUTCOME_LABEL[value],
              })),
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
