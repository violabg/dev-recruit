import { FieldValues } from "react-hook-form";
import { MultiSelect, OptionType } from "../multi-select";
import { BaseController, BaseControllerProps } from "./base-controller";

type FieldSelectProps<T extends FieldValues> = {
  placeholder?: string;
  ariaLabel?: string;
  options: OptionType[];
  grouped?: boolean;
  disabled?: boolean;
  showClear?: boolean;
  onChange?: (values: string[]) => void;
} & Omit<BaseControllerProps<T>, "children">;

export function MultiSelectField<T extends FieldValues>({
  control,
  name,
  label,
  ariaLabel,
  description,
  disableFieldError = false,
  required,
  options,
  grouped,
  placeholder,
  disabled,
  showClear,
  onChange,
}: FieldSelectProps<T>) {
  return (
    <BaseController
      control={control}
      name={name}
      label={label}
      description={description}
      disableFieldError={disableFieldError}
      required={required}
    >
      {({ field, fieldState, ariaDescribedBy }) => (
        <MultiSelect
          id={field.name}
          options={options}
          selected={field.value || []}
          onChange={(values) => {
            field.onChange(values);
            onChange?.(values);
          }}
          placeholder={placeholder}
          ariaLabel={ariaLabel}
          ariaLabelledBy={label ? `${field.name}-label` : undefined}
          invalid={!!fieldState.error}
          grouped={grouped}
          disabled={disabled}
          showClear={showClear}
          aria-describedby={ariaDescribedBy}
        />
      )}
    </BaseController>
  );
}
