import type { ComponentProps } from "react";
import { FieldValues } from "react-hook-form";
import PasswordInput from "../password-input";
import { BaseController, BaseControllerProps } from "./base-controller";

type FieldInputProps<T extends FieldValues> = Omit<
  ComponentProps<typeof PasswordInput>,
  "name" | "id" | "value" | "defaultValue"
> &
  Omit<BaseControllerProps<T>, "children">;

export function PasswordField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  disableFieldError = false,
  required,
  ...inputProps
}: FieldInputProps<T> & { required?: boolean }) {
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
        <PasswordInput
          id={field.name}
          aria-invalid={!!fieldState.error}
          aria-required={required}
          aria-describedby={
            fieldState.error ? `${field.name}-error` : undefined
          }
          {...field}
          value={field.value == null ? "" : String(field.value)}
          {...inputProps}
          className={`${inputProps.className || ""}`}
        />
      )}
    </BaseController>
  );
}
