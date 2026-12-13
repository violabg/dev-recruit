"use client";

import { useState } from "react";
import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form";
import { DatePicker } from "../date-picker";
import { Field, FieldDescription, FieldError, FieldLabel } from "../field";
import { TimeInput } from "../time-input";

function splitDateTime(value: unknown): {
  date: string | null;
  time: string | null;
} {
  if (typeof value !== "string" || !value.includes("T")) {
    return { date: null, time: null };
  }
  const [rawDate, rawTime] = value.split("T");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate ?? "") ? rawDate : null;
  const timeMatch = (rawTime ?? "").match(/^(\d{2}:\d{2})/);
  return { date, time: timeMatch ? timeMatch[1] : null };
}

type DateTimeFieldProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPath<T>;
  dateLabel?: string;
  timeLabel?: string;
  description?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  /** Earliest day the calendar offers, as YYYY-MM-DD */
  min?: string;
};

type DateTimeInputsProps = {
  name: string;
  value: unknown;
  onChange: (next: string) => void;
  onBlur: () => void;
  invalid: boolean;
  error?: { message?: string };
  dateLabel: string;
  timeLabel: string;
  description?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  min?: string;
};

function DateTimeInputs({
  name,
  value,
  onChange,
  onBlur,
  invalid,
  error,
  dateLabel,
  timeLabel,
  description,
  required,
  disabled,
  className,
  min,
}: DateTimeInputsProps) {
  const parsed = splitDateTime(value);
  const [lastEmitted, setLastEmitted] = useState(value);
  const [draftDate, setDraftDate] = useState<string | null>(parsed.date);
  const [draftTime, setDraftTime] = useState<string | null>(parsed.time);

  if (value !== lastEmitted) {
    setLastEmitted(value);
    setDraftDate(parsed.date);
    setDraftTime(parsed.time);
  }

  const dateValue = parsed.date ?? draftDate;
  const timeValue = parsed.time ?? draftTime;
  const errorId = invalid ? `${name}-error` : undefined;

  const handleDateChange = (nextDate: string | null) => {
    setDraftDate(nextDate);
    const emitted = nextDate && timeValue ? `${nextDate}T${timeValue}` : "";
    setLastEmitted(emitted);
    onChange(emitted);
  };

  const handleTimeChange = (nextTime: string | null) => {
    setDraftTime(nextTime);
    const emitted = dateValue && nextTime ? `${dateValue}T${nextTime}` : "";
    setLastEmitted(emitted);
    onChange(emitted);
  };

  return (
    <div className={className ?? "flex flex-col gap-1.5"}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8.5rem]">
        <Field name={`${name}-date`} invalid={invalid || undefined}>
          <FieldLabel htmlFor={`${name}-date`} className="font-bold">
            {dateLabel}
            {required && (
              <span aria-hidden className="ps-1 text-destructive">
                *
              </span>
            )}
          </FieldLabel>
          <DatePicker
            id={`${name}-date`}
            value={dateValue}
            onValueChange={handleDateChange}
            onBlur={onBlur}
            disabled={disabled}
            required={required}
            min={min}
            placeholder="gg/mm/aaaa"
            aria-invalid={invalid}
            aria-required={required}
            aria-describedby={errorId}
          />
        </Field>

        <Field name={`${name}-time`} invalid={invalid || undefined}>
          <FieldLabel htmlFor={`${name}-time`} className="font-bold">
            {timeLabel}
            {required && (
              <span aria-hidden className="ps-1 text-destructive">
                *
              </span>
            )}
          </FieldLabel>
          <TimeInput
            id={`${name}-time`}
            value={timeValue}
            onValueChange={(next) => handleTimeChange(next)}
            disabled={disabled}
            required={required}
            aria-invalid={invalid || undefined}
            aria-required={required}
            aria-describedby={errorId}
          />
        </Field>
      </div>
      {description && <FieldDescription>{description}</FieldDescription>}
      {invalid && <FieldError id={errorId} errors={[error]} />}
    </div>
  );
}

export function DateTimeField<T extends FieldValues>({
  control,
  name,
  dateLabel = "Data",
  timeLabel = "Ora",
  description,
  required = false,
  disabled,
  className,
  min,
}: DateTimeFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      rules={{ required }}
      render={({ field, fieldState }) => (
        <DateTimeInputs
          name={field.name}
          value={field.value}
          onChange={field.onChange}
          onBlur={field.onBlur}
          invalid={fieldState.invalid}
          error={fieldState.error}
          dateLabel={dateLabel}
          timeLabel={timeLabel}
          description={description}
          required={required}
          disabled={disabled}
          className={className}
          min={min}
        />
      )}
    />
  );
}
