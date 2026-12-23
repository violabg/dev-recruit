"use client";

import { useAction } from "@/hooks/use-action";
import { CorrectionReasonField } from "@/components/admin/correction-confirm";
import {
  ADVANCE_OPINION_LABEL,
  EXERCISE_OUTCOME_LABEL,
} from "@/lib/presentation/session";
import { ADVANCE_OPINION_VALUES } from "@/lib/schemas/session";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, SwitchField, TextareaField } from "@/components/ui/rhf-inputs";
import { adminUpdateFeedbackAction } from "@/lib/actions/admin/entities";
import {
  adminFeedbackFormSchema,
  type AdminFeedbackFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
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
  const { run, isPending } = useAction();
  const [reason, setReason] = useState("");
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
    run(() => adminUpdateFeedbackAction(feedback.id, values, reason), {
      success: "Riscontri aggiornati", onSuccess: () => setReason(""),
    });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Riscontri</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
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
