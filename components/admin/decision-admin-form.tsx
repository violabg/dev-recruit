"use client";

import { useAction } from "@/hooks/use-action";
import { CorrectionReasonField } from "@/components/admin/correction-confirm";
import { DECISION_OUTCOME_OPTIONS } from "@/lib/presentation/decision";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  NumberField,
  SelectField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
import { adminUpdateDecisionAction } from "@/lib/actions/admin/entities";
import {
  adminDecisionFormSchema,
  type AdminDecisionFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

/** Admin edit of a decision: the outcome, then only the fields of that outcome. */
export function DecisionAdminForm({
  decision,
  reasons,
  contractTypes,
}: {
  decision: {
    id: string;
    decision: AdminDecisionFormData["decision"];
    decisionReasonId: string | null;
    decisionNote: string | null;
    decisionSalary: number | null;
    decisionContractType: string | null;
    decisionDailyRate: number | null;
    decisionDurationMonths: number | null;
  };
  reasons: { id: string; label: string }[];
  contractTypes: string[];
}) {
  const { run, isPending } = useAction();
  const [reason, setReason] = useState("");
  const form = useForm<
    z.input<typeof adminDecisionFormSchema>,
    unknown,
    AdminDecisionFormData
  >({
    resolver: zodResolver(adminDecisionFormSchema),
    values: {
      decision: decision.decision,
      decisionReasonId: decision.decisionReasonId,
      decisionNote: decision.decisionNote,
      decisionSalary: decision.decisionSalary,
      decisionContractType: decision.decisionContractType,
      decisionDailyRate: decision.decisionDailyRate,
      decisionDurationMonths: decision.decisionDurationMonths,
    },
  });

  const outcome = useWatch({ control: form.control, name: "decision" });

  const onSubmit = form.handleSubmit((values) => {
    run(() => adminUpdateDecisionAction(decision.id, values, reason), {
      success: "Decisione aggiornata", onSuccess: () => setReason(""),
    });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Decisione</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <SelectField
            control={form.control}
            name="decision"
            label="Esito"
            options={[
              { value: "", label: "Nessuna decisione" },
              ...DECISION_OUTCOME_OPTIONS,
            ]}
            onValueChange={(value) =>
              form.setValue("decision", (value || null) as never, {
                shouldDirty: true,
              })
            }
          />
          {outcome === "rejected" && (
            <SelectField
              control={form.control}
              name="decisionReasonId"
              label="Motivo"
              options={[
                { value: "", label: "Nessuno" },
                ...reasons.map((reason) => ({
                  value: reason.id,
                  label: reason.label,
                })),
              ]}
              onValueChange={(value) =>
                form.setValue("decisionReasonId", value || null, {
                  shouldDirty: true,
                })
              }
            />
          )}
          {outcome && (
            <TextareaField
              control={form.control}
              name="decisionNote"
              label="Nota"
              maxLength={2000}
            />
          )}
          {outcome === "hired" && (
            <>
              <NumberField
                control={form.control}
                name="decisionSalary"
                label="RAL (€)"
                min={0}
                emptyValue={null}
              />
              <SelectField
                control={form.control}
                name="decisionContractType"
                label="Contratto"
                options={[
                  { value: "", label: "Nessuno" },
                  ...contractTypes.map((type) => ({ value: type, label: type })),
                ]}
                onValueChange={(value) =>
                  form.setValue("decisionContractType", value || null, {
                    shouldDirty: true,
                  })
                }
              />
            </>
          )}
          {outcome === "engaged" && (
            <>
              <NumberField
                control={form.control}
                name="decisionDailyRate"
                label="Tariffa giornaliera (€)"
                min={0}
                emptyValue={null}
              />
              <NumberField
                control={form.control}
                name="decisionDurationMonths"
                label="Durata (mesi)"
                min={1}
                emptyValue={null}
              />
            </>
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
