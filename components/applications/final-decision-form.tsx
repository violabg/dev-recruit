"use client";

import { NoteActions } from "@/components/notes/note-actions";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { ActionBar } from "@/components/work-section";
import { useAction } from "@/hooks/use-action";
import { DECISION_OUTCOME_LABEL } from "@/lib/presentation/decision";
import { Button } from "@/components/ui/button";
import {
  NumberField,
  SelectField,
  TextareaField,
} from "@/components/ui/rhf-inputs";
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
  candidateName,
  positionTitle,
  applicationId,
  engagementType,
  contractTypes,
  reasons,
}: {
  candidateName: string;
  positionTitle: string;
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
    values: { applicationId } as z.input<
      typeof recordApplicationDecisionSchema
    >,
  });

  const outcome = useWatch({ control: form.control, name: "outcome" });
  const outcomeOptions = OUTCOMES_BY_ENGAGEMENT[engagementType].map(
    (value) => ({
      value,
      label: DECISION_OUTCOME_LABEL[value],
    }),
  );

  const onSubmit = form.handleSubmit(async (values) => {
    const terms =
      values.outcome === "hired"
        ? `RAL ${values.salary} € · ${values.contractType}`
        : values.outcome === "engaged"
          ? `${values.dailyRate} €/giorno · ${values.durationMonths} mesi`
          : reasons.find((reason) => reason.id === values.reasonId)?.label;
    const title = `${candidateName} · ${positionTitle} — ${DECISION_OUTCOME_LABEL[values.outcome]}`;
    const confirmed = await confirmDialog({
      title,
      description: `${terms ?? ""}. ${values.note ? values.note + " " : ""}La candidatura verrà chiusa. Solo un amministratore potrà correggere la decisione.`,
      destructive: false,
      confirmLabel: "Conferma decisione",
      agentConfirm: `Confermi la decisione finale per ${title}?`,
    });
    if (!confirmed) return;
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
          <NumberField
            control={form.control}
            name="salary"
            label="RAL (€)"
            min={0}
            step={500}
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
          <NumberField
            control={form.control}
            name="dailyRate"
            label="Tariffa giornaliera (€)"
            min={0}
            step={10}
          />
          <NumberField
            control={form.control}
            name="durationMonths"
            label="Durata (mesi)"
            min={1}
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
        </>
      )}

      {outcome && (
        <TextareaField
          control={form.control}
          name="note"
          label="Nota facoltativa"
          maxLength={2000}
          footer={(field) => <NoteActions {...field} disabled={isPending} />}
        />
      )}

      <ActionBar hint="Controlla i dati prima di confermare la chiusura della candidatura.">
        <Button type="submit" disabled={isPending}>
          Registra la decisione
        </Button>
      </ActionBar>
    </form>
  );
}
