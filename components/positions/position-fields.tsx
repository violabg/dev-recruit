"use client";

import { SelectItem } from "@/components/ui/select";
import type { PositionFieldOptions } from "@/lib/data/reference-data";
import type { PositionEditData } from "@/lib/schemas";
import type { Control } from "react-hook-form";
import { InputField } from "../ui/rhf-inputs/input-field";
import { SelectField } from "../ui/rhf-inputs/select-field";
import { TextareaField } from "../ui/rhf-inputs/textarea-field";

export type PositionFormValues = PositionEditData & { pathTemplateId?: string };

type FieldsProps = { control: Control<PositionFormValues> };

export function PositionTitleField({ control }: FieldsProps) {
  return (
    <InputField<PositionFormValues>
      name="title"
      control={control}
      label="Titolo della posizione"
      required
      placeholder="es. Sviluppatore Frontend React"
      description="Inserisci un titolo chiaro e descrittivo"
    />
  );
}

export function PositionContractField({
  control,
  contractTypes,
}: FieldsProps & Pick<PositionFieldOptions, "contractTypes">) {
  return (
    <SelectField<PositionFormValues>
      control={control}
      name="contractType"
      label="Tipo di contratto"
      description="Indica il tipo di contratto previsto"
      placeholder="Seleziona un contratto"
      triggerProps={{ className: "w-full" }}
    >
      {contractTypes.map((type) => (
        <SelectItem key={type} value={type}>
          {type}
        </SelectItem>
      ))}
    </SelectField>
  );
}

export function PositionDescriptionField({
  control,
  description = "Descrivi dettagliatamente la posizione. L'IA può aiutarti.",
  className,
}: FieldsProps & { description?: string; className?: string }) {
  return (
    <TextareaField<PositionFormValues>
      control={control}
      name="description"
      label="Job Description"
      description={description}
      placeholder="Descrivi la posizione, le responsabilità e i requisiti..."
      className={className}
    />
  );
}
