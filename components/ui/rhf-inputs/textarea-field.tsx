import type { ComponentProps, ReactNode } from "react";
import { FieldValues } from "react-hook-form";
import { Textarea } from "../textarea";
import { BaseController, BaseControllerProps } from "./base-controller";

type FieldTextareaProps<T extends FieldValues> = Omit<
  ComponentProps<typeof Textarea>,
  "name" | "id" | "value" | "defaultValue"
> & {
  maxLength?: number;
  /** Rendered under the textarea with the field's text and setter */
  footer?: (field: {
    value: string;
    onChange: (value: string) => void;
  }) => ReactNode;
} & Omit<BaseControllerProps<T>, "children">;

export function TextareaField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  maxLength,
  disableFieldError = false,
  required,
  footer,
  ...textareaProps
}: FieldTextareaProps<T> & { required?: boolean }) {
  return (
    <BaseController
      control={control}
      name={name}
      label={label}
      required={required}
      description={description}
      disableFieldError={disableFieldError}
    >
      {({ field, fieldState }) => {
        const text = field.value == null ? "" : String(field.value);
        const input = (
          <Textarea
            id={field.name}
            aria-required={required}
            {...field}
            value={text}
            {...textareaProps}
            aria-invalid={!!fieldState.error}
            aria-describedby={
              fieldState.error ? `${field.name}-error` : undefined
            }
          />
        );

        if (!footer && !maxLength) return input;

        return (
          <div className="flex flex-col gap-1.5">
            {input}
            <div className="flex items-center gap-2">
              {footer?.({ value: text, onChange: field.onChange })}
              {maxLength && (
                <span className="ml-auto shrink-0 text-muted-foreground text-xs tabular-nums">
                  {text.length}/{maxLength}
                </span>
              )}
            </div>
          </div>
        );
      }}
    </BaseController>
  );
}
