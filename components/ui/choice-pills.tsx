"use client";

import { Radio, RadioGroup } from "@ui-sdk/react/radio";

export function ChoicePills<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  readOnly,
  required,
  name,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
}) {
  return (
    <RadioGroup
      aria-label={label}
      name={name}
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      required={required}
      onValueChange={(next) => {
        if (next !== null && options.some((item) => item.value === next))
          onChange(next);
      }}
      className="flex flex-wrap gap-1.5"
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="relative flex min-h-9 min-w-9 grow cursor-pointer items-center justify-center rounded-lg border border-muted-foreground/60 bg-card px-2 py-1 text-center text-sm font-semibold whitespace-nowrap tabular-nums text-heading has-data-checked:border-primary-ink has-data-checked:bg-primary-ink has-data-checked:text-card has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-data-disabled:opacity-60 has-data-readonly:cursor-default hover:border-primary-ink"
        >
          <Radio
            className="sr-only"
            value={option.value}
            aria-label={option.label}
          />
          {option.label}
        </label>
      ))}
    </RadioGroup>
  );
}
