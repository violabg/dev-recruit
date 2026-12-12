"use client";

import type { ComponentProps } from "react";
import { FieldValues } from "react-hook-form";
import { DatePicker } from "../date-picker";
import { BaseController, BaseControllerProps } from "./base-controller";

type DateFieldProps<T extends FieldValues> = Omit<
  ComponentProps<typeof DatePicker>,
  "id" | "value" | "defaultValue" | "onValueChange"
> & {
  emptyValue?: "" | null | undefined;
  required?: boolean;
} & Omit<BaseControllerProps<T>, "children">;

export function DateField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  disableFieldError = false,
  required,
  emptyValue = "",
  ...datePickerProps
}: DateFieldProps<T>) {
  return (
    <BaseController
      control={control}
      name={name}
      label={label}
      required={required}
      description={description}
      disableFieldError={disableFieldError}
    >
      {({ field, fieldState }) => (
        <DatePicker
          {...datePickerProps}
          id={field.name}
          value={
            typeof field.value === "string" && field.value.length > 0
              ? field.value
              : null
          }
          onValueChange={(next) => {
            field.onChange(next ?? emptyValue);
          }}
          aria-invalid={!!fieldState.error}
          aria-required={required}
          aria-describedby={
            fieldState.error ? `${field.name}-error` : undefined
          }
          onBlur={field.onBlur}
        />
      )}
    </BaseController>
  );
}
