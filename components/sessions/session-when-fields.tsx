"use client";

import { InputField, MultiSelectField } from "@/components/ui/rhf-inputs";
import type { UserOption } from "@/lib/data/users";
import type {
  Control,
  FieldErrors,
  FieldValues,
  Path,
  Resolver,
  UseFormSetValue,
} from "react-hook-form";

/** 'YYYY-MM-DDTHH:mm' of a date in the browser's time zone */
export function toDateTimeLocalValue(date: Date | string): string {
  const value = typeof date === "string" ? new Date(date) : date;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(
    value.getDate(),
  )}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

/** ISO string of a datetime-local value, read with the browser's offset */
export function localDateTimeToIso(value: string): string {
  if (!value) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

/** Resolver of a schema whose scheduledAt is an ISO datetime. */
export function withLocalScheduledAt<T extends { scheduledAt: string }>(
  resolver: Resolver<T>,
): Resolver<T> {
  return (values, context, options) =>
    resolver(
      { ...values, scheduledAt: localDateTimeToIso(values.scheduledAt) },
      context,
      options,
    );
}

type WhenValues = FieldValues & {
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl?: string;
  interviewerIds: string[];
};

/** Date and time, duration, meeting link and interviewers of a session. */
export function SessionWhenFields<T extends WhenValues>({
  control,
  setValue,
  errors,
  users,
  disabled,
}: {
  control: Control<T>;
  setValue: UseFormSetValue<T>;
  errors: FieldErrors<T>;
  users: UserOption[];
  disabled?: boolean;
}) {
  const userOptions = users.map((user) => ({
    value: user.id,
    label: user.name || user.email,
  }));

  const interviewersError = errors.interviewerIds as
    | { message?: string; root?: { message?: string } }
    | undefined;
  const interviewersMessage =
    interviewersError?.root?.message ?? interviewersError?.message;

  return (
    <>
      <div className="@container">
        <div className="grid gap-4 @md:grid-cols-[1fr_10rem]">
          <InputField
            control={control}
            name={"scheduledAt" as Path<T>}
            label="Data e ora"
            type="datetime-local"
            required
            disabled={disabled}
          />
          <InputField
            control={control}
            name={"durationMinutes" as Path<T>}
            label="Durata (minuti)"
            type="number"
            min={10}
            max={480}
            required
            disabled={disabled}
            onChange={(event) =>
              setValue(
                "durationMinutes" as Path<T>,
                event.currentTarget.valueAsNumber as T[Path<T>],
                { shouldDirty: true, shouldValidate: true },
              )
            }
          />
        </div>
      </div>

      <InputField
        control={control}
        name={"meetingUrl" as Path<T>}
        label="Link della riunione"
        type="url"
        placeholder="https://"
        disabled={disabled}
      />

      <MultiSelectField
        control={control}
        name={"interviewerIds" as Path<T>}
        label="Intervistatori"
        placeholder="Scegli gli intervistatori"
        options={userOptions}
        showClear
        disabled={disabled}
      />
      {interviewersMessage && (
        <p className="text-sm text-destructive">{interviewersMessage}</p>
      )}
    </>
  );
}
