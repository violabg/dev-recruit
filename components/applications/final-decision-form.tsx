"use client";

import { useAction } from "@/hooks/use-action";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";
import { Button } from "@/components/ui/button";
import { InputField, SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import { recordApplicationDecisionAction } from "@/lib/actions/application-decisions";
import type { EngagementType } from "@/lib/prisma/client";
import {
  recordApplicationDecisionSchema,
  type RecordApplicationDecisionInput,
} from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

const OUTCOMES_BY_ENGAGEMENT: Record<
  EngagementType,
  ("hired" | "engaged" | "rejected")[]
> = {
  internal: ["hired", "rejected"],
  external: ["engaged", "rejected"],
};

/**
 * Records the final decision: assunto (RAL and contract) or ingaggiato (rate
 * and duration) for the engagement type, scartato with its reason.
 */
export function FinalDecisionForm({
  applicationId,
  engagementType,
  contractTypes,
  reasons,
}: {
  applicationId: string;
  engagementType: EngagementType;
  contractTypes: string[];
  reasons: { id: string; label: string }[];
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const form = useForm<
    z.input<typeof recordApplicationDecisionSchema>,
    unknown,
    RecordApplicationDecisionInput
  >({
    resolver: zodResolver(recordApplicationDecisionSchema),
    values: { applicationId } as z.input<typeof recordApplicationDecisionSchema>,
  });

  const outcome = useWatch({ control: form.control, name: "outcome" });
  const outcomeOptions = OUTCOMES_BY_ENGAGEMENT[engagementType].map((value) => ({
    value,
    label: DECISION_OUTCOME_LABEL[value],
  }));

  const setNumber = (
    name: "salary" | "dailyRate" | "durationMonths",
    raw: string,
  ) => {
    form.setValue(name, raw === "" ? undefined : Number(raw), {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const onSubmit = form.handleSubmit((values) => {
    run(() => recordApplicationDecisionAction(values), {
      success: "Decisione registrata",
      onSuccess: () => router.refresh(),
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <SelectField
        control={form.control}
        name="outcome"
        label="Esito"
        placeholder="Scegli l'esito"
        options={outcomeOptions}
        required
      />

      {outcome === "hired" && (
        <>
          <InputField
            control={form.control}
            name="salary"
            label="RAL (€)"
            type="number"
            min={0}
            onChange={(event) => setNumber("salary", event.target.value)}
          />
          <SelectField
            control={form.control}
            name="contractType"
            label="Tipo di contratto"
            placeholder="Scegli il contratto"
            options={contractTypes.map((type) => ({
              value: type,
              label: type,
            }))}
            required
          />
        </>
      )}

      {outcome === "engaged" && (
        <>
          <InputField
            control={form.control}
            name="dailyRate"
            label="Tariffa giornaliera (€)"
            type="number"
            min={0}
            onChange={(event) => setNumber("dailyRate", event.target.value)}
          />
          <InputField
            control={form.control}
            name="durationMonths"
            label="Durata (mesi)"
            type="number"
            min={1}
            onChange={(event) =>
              setNumber("durationMonths", event.target.value)
            }
          />
        </>
      )}

      {outcome === "rejected" && (
        <>
          <SelectField
            control={form.control}
            name="reasonId"
            label="Motivo"
            placeholder="Scegli un motivo"
            options={reasons.map((reason) => ({
              value: reason.id,
              label: reason.label,
            }))}
            required
          />
          <TextareaField
            control={form.control}
            name="note"
            label="Nota"
            maxLength={2000}
          />
        </>
      )}

      <div>
        <Button
          type="submit"
          disabled={isPending}
          data-agent-confirm="Registrare definitivamente la decisione finale su questa candidatura?"
        >
          Registra la decisione
        </Button>
      </div>
    </form>
  );
}
