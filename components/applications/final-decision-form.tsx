"use client";

import { DECISION_OUTCOME_LABEL } from "@/components/applications/decision/decision-presentation";
import { Button } from "@/components/ui/button";
import { InputField, SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import { recordApplicationDecisionAction } from "@/lib/actions/application-decisions";
import type { EngagementType } from "@/lib/prisma/client";
import {
  recordApplicationDecisionSchema,
  type RecordApplicationDecisionInput,
} from "@/lib/schemas";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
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
  const [isPending, startTransition] = useTransition();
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
    startTransition(async () => {
      try {
        unwrap(await recordApplicationDecisionAction(values));
        toast.success("Decisione registrata");
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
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
        <Button type="submit" disabled={isPending}>
          Registra la decisione
        </Button>
      </div>
    </form>
  );
}
