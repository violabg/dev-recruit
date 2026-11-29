"use client";

import { DECISION_OUTCOME_OPTIONS } from "@/components/applications/decision/decision-presentation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import { adminUpdateDecisionAction } from "@/lib/actions/admin/entities";
import {
  adminDecisionFormSchema,
  type AdminDecisionFormData,
} from "@/lib/schemas/admin";
import { errorMessage } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

/** Admin edit of a decision: outcome, reason, note and economic terms. */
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
  const [isPending, startTransition] = useTransition();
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

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await adminUpdateDecisionAction(decision.id, values);
      if (!result.success) {
        toast.error(errorMessage(result.error));
        return;
      }
      toast.success("Decisione aggiornata");
    });
  });

  const setNumber = (
    name:
      | "decisionSalary"
      | "decisionDailyRate"
      | "decisionDurationMonths",
    raw: string,
  ) => {
    form.setValue(name, raw === "" ? null : Number(raw), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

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
          <TextareaField
            control={form.control}
            name="decisionNote"
            label="Nota"
            maxLength={2000}
          />
          <InputField
            control={form.control}
            name="decisionSalary"
            label="RAL (€)"
            type="number"
            min={0}
            onChange={(event) =>
              setNumber("decisionSalary", event.target.value)
            }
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
          <InputField
            control={form.control}
            name="decisionDailyRate"
            label="Tariffa giornaliera (€)"
            type="number"
            min={0}
            onChange={(event) =>
              setNumber("decisionDailyRate", event.target.value)
            }
          />
          <InputField
            control={form.control}
            name="decisionDurationMonths"
            label="Durata (mesi)"
            type="number"
            min={1}
            onChange={(event) =>
              setNumber("decisionDurationMonths", event.target.value)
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
