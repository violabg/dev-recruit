"use client";

import {
  DateField,
  InputField,
  NumberField,
  SelectField,
} from "@/components/ui/rhf-inputs";
import type { EngagementType } from "@/lib/db-types";
import { compensationLabel, WORK_MODE_LABEL } from "@/lib/presentation/session";
import { WORK_MODE_VALUES } from "@/lib/schemas/application";
import type { PracticalInfo } from "@/lib/schemas";
import type { Control, FieldPath, FieldValues } from "react-hook-form";

const WORK_MODE_OPTIONS = WORK_MODE_VALUES.map((value) => ({
  value,
  label: WORK_MODE_LABEL[value],
}));

/**
 * The practical information of an application, as form fields: at the top of
 * the form's values, or under the key given as `under`.
 */
export function PracticalInfoFields<T extends FieldValues>({
  control,
  engagementType,
  under,
}: {
  control: Control<T>;
  engagementType: EngagementType;
  under?: string;
}) {
  const name = (field: keyof PracticalInfo) =>
    (under ? `${under}.${field}` : field) as FieldPath<T>;

  return (
    <>
      <NumberField
        control={control}
        name={name("expectedCompensation")}
        label={compensationLabel(engagementType)}
        min={0}
      />
      <InputField
        control={control}
        name={name("noticePeriod")}
        label="Preavviso"
      />
      <DateField
        control={control}
        name={name("availableFrom")}
        label="Disponibile dal"
        emptyValue={undefined}
      />
      <SelectField
        control={control}
        name={name("workMode")}
        label="Modalità"
        placeholder="Scegli la modalità"
        options={WORK_MODE_OPTIONS}
      />
      <InputField control={control} name={name("location")} label="Luogo" />
    </>
  );
}
