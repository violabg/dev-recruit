"use client";

import {
  DateTimeField,
  InputField,
  NumberField,
} from "@/components/ui/rhf-inputs";
import { DirectoryUsersField } from "@/components/users/directory-user-picker";
import { useInterviewerOverlaps } from "@/hooks/use-interviewer-overlaps";
import type { UserOption } from "@/lib/data/users";
import { formatDayMonth, formatTime } from "@/lib/utils/dates";
import { useWatch } from "react-hook-form";
import type {
  Control,
  FieldErrors,
  FieldValues,
  Path,
  Resolver,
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
function localDateTimeToIso(value: string): string {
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
  errors,
  users,
  sessionId,
  disabled,
}: {
  control: Control<T>;
  errors: FieldErrors<T>;
  users: UserOption[];
  /** The session being rescheduled: it does not count as an overlap */
  sessionId?: string;
  disabled?: boolean;
}) {
  const interviewersError = errors.interviewerIds as
    | { message?: string; root?: { message?: string } }
    | undefined;
  const interviewersMessage =
    interviewersError?.root?.message ?? interviewersError?.message;
  const [scheduledAt, durationMinutes, interviewerIds] = useWatch({
    control,
    name: ["scheduledAt", "durationMinutes", "interviewerIds"] as Path<T>[],
  }) as unknown as [string, number, string[]];
  const overlaps = useInterviewerOverlaps({
    scheduledAt: localDateTimeToIso(scheduledAt),
    durationMinutes,
    interviewerIds,
    sessionId,
  });

  return (
    <>
      <div className="@container">
        <div className="grid gap-4 @md:grid-cols-[1fr_10rem]">
          <DateTimeField
            control={control}
            name={"scheduledAt" as Path<T>}
            required
            disabled={disabled}
            min={toDateTimeLocalValue(new Date()).slice(0, 10)}
            description="Non nel passato, e dopo la fine delle altre sessioni della candidatura."
          />
          <NumberField
            control={control}
            name={"durationMinutes" as Path<T>}
            label="Durata (minuti)"
            min={10}
            max={480}
            step={5}
            required
            disabled={disabled}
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

      <DirectoryUsersField
        control={control}
        name={"interviewerIds" as Path<T>}
        label="Intervistatori"
        placeholder="Scegli o cerca dipendenti Spindox"
        initialUsers={users}
        showClear
        disabled={disabled}
      />
      {interviewersMessage && (
        <p className="text-sm text-destructive">{interviewersMessage}</p>
      )}

      <div role="status">
        {overlaps.length > 0 && (
          <div className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
            <ul>
              {overlaps.map((overlap) => (
                <li key={overlap.key}>
                  {overlap.name} ha già una sessione il{" "}
                  {formatDayMonth(overlap.scheduledAt)} dalle{" "}
                  {formatTime(overlap.scheduledAt)} alle{" "}
                  {formatTime(overlap.endsAt)}.
                </li>
              ))}
            </ul>
            <p>Puoi pianificare lo stesso.</p>
          </div>
        )}
      </div>
    </>
  );
}
