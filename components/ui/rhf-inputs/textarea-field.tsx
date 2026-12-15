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
          <div className="relative">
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
              className={`${maxLength ? "pr-16" : ""} ${
                textareaProps.className || ""
              }`}
            />
            {maxLength && (
              <div className="top-3 right-3 absolute bg-background/80 px-1 rounded text-muted-foreground text-xs pointer-events-none">
                {text.length}/{maxLength}
              </div>
            )}
          </div>
        );

        if (!footer) return input;

        return (
          <div className="flex flex-col gap-2">
            {input}
            {footer({ value: text, onChange: field.onChange })}
          </div>
        );
      }}
    </BaseController>
  );
}
