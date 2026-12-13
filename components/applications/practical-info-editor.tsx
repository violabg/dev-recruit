"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import {
  DateField,
  InputField,
  NumberField,
  SelectField,
} from "@/components/ui/rhf-inputs";
import {
  WORK_MODE_LABEL,
  compensationLabel,
} from "@/lib/presentation/session";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import {
  importPracticalInfoValueAction,
  updateApplicationPracticalInfoAction,
} from "@/lib/actions/applications";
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

/** Practical information a sent feedback reports, with who sent it. */
export type ReportedPracticalInfo = {
  feedbackId: string;
  interviewerName: string;
  info: PracticalInfo;
};

const FIELD_LABEL: Record<keyof PracticalInfo, string> = {
  expectedCompensation: "Retribuzione",
  noticePeriod: "Preavviso",
  availableFrom: "Disponibile dal",
  workMode: "Modalità",
  location: "Luogo",
};

const FIELDS = Object.keys(FIELD_LABEL) as (keyof PracticalInfo)[];

const valueText = (info: PracticalInfo, field: keyof PracticalInfo) =>
  field === "workMode" && info.workMode
    ? WORK_MODE_LABEL[info.workMode]
    : field === "expectedCompensation"
      ? `${info.expectedCompensation} €`
      : String(info[field]);

const WORK_MODE_OPTIONS = (
  ["onsite", "hybrid", "remote"] as const
).map((value) => ({ value, label: WORK_MODE_LABEL[value] }));

/**
 * Practical information of the application: the owner edits it seeing what
 * the submitted feedbacks report, and imports a reported value with
 * confirmation; nothing is copied automatically.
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
  reported: ReportedPracticalInfo[];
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

  const importValue = (
    report: ReportedPracticalInfo,
    field: keyof PracticalInfo,
  ) => {
    void confirmDialog({
      title: `Importare ${FIELD_LABEL[field].toLowerCase()}?`,
      description: `Il valore "${valueText(report.info, field)}" indicato da ${report.interviewerName} sostituisce quello attuale. Gli altri valori restano invariati.`,
      confirmLabel: "Importa",
      destructive: false,
      action: () =>
        run(
          () =>
            importPracticalInfoValueAction({
              applicationId,
              feedbackId: report.feedbackId,
              field,
            }),
          {
            success: "Valore importato",
            onSuccess: () => router.refresh(),
          },
        ),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
        <NumberField
          control={form.control}
          name="expectedCompensation"
          label={compensationLabel(engagementType)}
          min={0}
        />
        <InputField
          control={form.control}
          name="noticePeriod"
          label="Preavviso"
        />
        <DateField
          control={form.control}
          name="availableFrom"
          label="Disponibile dal"
          emptyValue={undefined}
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
          {reported.map((report) => (
            <div key={report.feedbackId} className="flex flex-col gap-1">
              <p className="font-medium text-xs">{report.interviewerName}</p>
              <ul className="flex flex-col gap-1 text-muted-foreground text-xs">
                {FIELDS.filter(
                  (field) => report.info[field] != null && report.info[field] !== "",
                ).map((field) => (
                  <li key={field} className="flex items-center justify-between gap-2">
                    <span>
                      {FIELD_LABEL[field]}: {valueText(report.info, field)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isPending}
                      onClick={() => importValue(report, field)}
                      aria-label={`Importa ${FIELD_LABEL[field].toLowerCase()} da ${report.interviewerName}`}
                    >
                      Importa
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
