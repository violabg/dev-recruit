"use client";

import type { ComponentProps } from "react";
import { FieldValues } from "react-hook-form";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "../number-input";
import { BaseController, BaseControllerProps } from "./base-controller";

type NumberFieldProps<T extends FieldValues> = Omit<
  ComponentProps<typeof NumberInput>,
  "name" | "value" | "defaultValue" | "onValueChange"
> & {
  placeholder?: string;
  className?: string;
  emptyValue?: "" | null | undefined;
  showSteppers?: boolean;
  required?: boolean;
} & Omit<BaseControllerProps<T>, "children">;

function toNumberOrNull(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const parsed = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function NumberField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  disableFieldError = false,
  required,
  placeholder,
  className,
  emptyValue = undefined,
  showSteppers = true,
  ...numberInputProps
}: NumberFieldProps<T>) {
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
        <NumberInput
          {...numberInputProps}
          value={toNumberOrNull(field.value)}
          onValueChange={(next) => {
            field.onChange(next === null ? emptyValue : next);
          }}
        >
          <NumberInputGroup className={className}>
            {showSteppers && <NumberInputDecrement />}
            <NumberInputControl
              id={field.name}
              placeholder={placeholder}
              aria-invalid={!!fieldState.error}
              aria-required={required}
              aria-describedby={
                fieldState.error ? `${field.name}-error` : undefined
              }
              onBlur={field.onBlur}
            />
            {showSteppers && <NumberInputIncrement />}
          </NumberInputGroup>
        </NumberInput>
      )}
    </BaseController>
  );
}
