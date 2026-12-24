"use client";

import { NoteActions } from "@/components/notes/note-actions";
import { SelectItem } from "@/components/ui/select";
import type { PositionFieldOptions } from "@/lib/data/reference-data";
import type { PositionEditData } from "@/lib/schemas";
import type { Control } from "react-hook-form";
import type { UserOption } from "@/lib/data/users";
import { ENGAGEMENT_TYPE_OPTIONS } from "@/lib/presentation/position-status";
import { Label } from "../ui/label";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import { BaseController } from "../ui/rhf-inputs/base-controller";
import { InputWithTagField } from "../ui/rhf-inputs/input-with-tag-field";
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

export function PositionEngagementField({
  control,
  required,
}: FieldsProps & { required?: boolean }) {
  return (
    <BaseController<PositionFormValues>
      control={control}
      name="engagementType"
      label="Tipo di ingaggio"
      required={required}
    >
      {({ field }) => (
        <RadioGroup
          value={(field.value as string | undefined) ?? ""}
          onValueChange={field.onChange}
          className="flex flex-col gap-3 @3xl/page:flex-row"
        >
          {ENGAGEMENT_TYPE_OPTIONS.map((option) => (
            <div
              key={option.value}
              className="flex items-center gap-2 p-3 border rounded-md"
            >
              <RadioGroupItem
                value={option.value}
                id={`engagement-${option.value}`}
              />
              <Label htmlFor={`engagement-${option.value}`}>
                {option.label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      )}
    </BaseController>
  );
}

export function PositionOwnerField({
  control,
  users,
}: FieldsProps & { users: UserOption[] }) {
  return (
    <SelectField<PositionFormValues>
      control={control}
      name="ownerId"
      label="Responsabile"
      required
      placeholder="Scegli un responsabile"
      triggerProps={{ className: "w-full" }}
    >
      {users.map((user) => (
        <SelectItem key={user.id} value={user.id}>
          {user.name}
        </SelectItem>
      ))}
    </SelectField>
  );
}

export function PositionLevelField({
  control,
  experienceLevels,
}: FieldsProps & Pick<PositionFieldOptions, "experienceLevels">) {
  return (
    <SelectField<PositionFormValues>
      control={control}
      name="experienceLevel"
      label="Livello di esperienza"
      description="Indica il livello di esperienza richiesto"
      placeholder="Seleziona un livello"
      triggerProps={{ className: "w-full" }}
    >
      {experienceLevels.map((level) => (
        <SelectItem key={level} value={level}>
          {level}
        </SelectItem>
      ))}
    </SelectField>
  );
}

/** Tech stack and soft skills, one after the other */
export function PositionSkillsFields({ control }: FieldsProps) {
  return (
    <>
      <InputWithTagField<PositionFormValues>
        control={control}
        name="skills"
        label="Tech Stack"
        description="Competenze tecniche richieste"
        placeholder="Aggiungi una competenza..."
        showClear
      />
      <InputWithTagField<PositionFormValues>
        control={control}
        name="softSkills"
        label="Soft Skills"
        description="Competenze trasversali"
        placeholder="Aggiungi una soft skill..."
        showClear
      />
    </>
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
  disabled,
}: FieldsProps & {
  description?: string;
  className?: string;
  /** Blocks dictation and rewrite, e.g. while the AI writes the text */
  disabled?: boolean;
}) {
  return (
    <TextareaField<PositionFormValues>
      control={control}
      name="description"
      label="Job Description"
      description={description}
      placeholder="Descrivi la posizione, le responsabilità e i requisiti..."
      className={className}
      footer={(field) => <NoteActions {...field} disabled={disabled} />}
    />
  );
}
