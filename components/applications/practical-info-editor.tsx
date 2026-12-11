"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/rhf-inputs";
import {
  WORK_MODE_LABEL,
  compensationLabel,
} from "@/lib/presentation/session";
import { updateApplicationPracticalInfoAction } from "@/lib/actions/applications";
import type { EngagementType } from "@/lib/prisma/client";
import {
  practicalInfoSchema,
  type PracticalInfo,
} from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";

const WORK_MODE_OPTIONS = (
  ["onsite", "hybrid", "remote"] as const
).map((value) => ({ value, label: WORK_MODE_LABEL[value] }));

/**
 * Practical information of the application: the owner edits it seeing what
 * the submitted feedbacks report; nothing is copied automatically.
 */
export function PracticalInfoEditor({
  applicationId,
  initial,
  engagementType,
  reported,
}: {
  applicationId: string;
  initial: PracticalInfo | null;
  engagementType: EngagementType;
  reported: PracticalInfo[];
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const formValues = useMemo<z.input<typeof practicalInfoSchema>>(
    () => ({
      expectedCompensation: initial?.expectedCompensation,
      noticePeriod: initial?.noticePeriod,
      availableFrom: initial?.availableFrom,
      workMode: initial?.workMode,
      location: initial?.location,
    }),
    [
      initial?.expectedCompensation,
      initial?.noticePeriod,
      initial?.availableFrom,
      initial?.workMode,
      initial?.location,
    ],
  );
  const form = useForm<
    z.input<typeof practicalInfoSchema>,
    unknown,
    PracticalInfo
  >({
    resolver: zodResolver(practicalInfoSchema),
    defaultValues: formValues,
    values: formValues,
  });

  const onSubmit = form.handleSubmit((values) => {
    run(
      () =>
        updateApplicationPracticalInfoAction({
          applicationId,
          practicalInfo: values,
        }),
      {
        success: "Informazioni pratiche salvate",
        onSuccess: () => router.refresh(),
      },
    );
  });

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
        <InputField
          control={form.control}
          name="expectedCompensation"
          label={compensationLabel(engagementType)}
          type="number"
          min={0}
          onChange={(event) => {
            const value = event.target.value;
            form.setValue(
              "expectedCompensation",
              value === "" ? undefined : Number(value),
              { shouldValidate: true, shouldDirty: true },
            );
          }}
        />
        <InputField
          control={form.control}
          name="noticePeriod"
          label="Preavviso"
        />
        <InputField
          control={form.control}
          name="availableFrom"
          label="Disponibile dal"
          type="date"
        />
        <SelectField
          control={form.control}
          name="workMode"
          label="Modalità"
          placeholder="Scegli la modalità"
          options={WORK_MODE_OPTIONS}
        />
        <InputField control={form.control} name="location" label="Luogo" />

        {form.formState.isDirty && (
          <p className="bg-warning/10 px-3 py-2 rounded-md text-warning text-sm">
            Modifiche non salvate
          </p>
        )}

        <Button type="submit" variant="outline" disabled={isPending}>
          Salva informazioni
        </Button>
      </form>

      {reported.length > 0 && (
        <div className="flex flex-col gap-2 border-t pt-3">
          <h3 className="font-medium text-sm">Dai riscontri inviati</h3>
          {reported.map((info, index) => (
            <ul key={index} className="text-muted-foreground text-xs">
              {info.expectedCompensation != null && (
                <li>Retribuzione: {info.expectedCompensation} €</li>
              )}
              {info.noticePeriod && <li>Preavviso: {info.noticePeriod}</li>}
              {info.availableFrom && <li>Disponibile dal: {info.availableFrom}</li>}
              {info.workMode && <li>Modalità: {WORK_MODE_LABEL[info.workMode]}</li>}
              {info.location && <li>Luogo: {info.location}</li>}
            </ul>
          ))}
        </div>
      )}
    </div>
  );
}
