"use client";

import * as DatePickerPrimitive from "@ui-sdk/react/date-picker";
import { cn } from "cn";
import { CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";

type SingleDatePickerProps = Omit<
  React.ComponentProps<typeof DatePickerPrimitive.DatePicker>,
  "mode" | "value" | "defaultValue" | "onValueChange"
> & {
  id?: string;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
  "aria-describedby"?: string;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
};

export function DatePicker({
  id,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  className,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-required": ariaRequired,
  "aria-describedby": ariaDescribedBy,
  onBlur,
  presentation = "auto",
  locale = "it-IT",
  ...props
}: SingleDatePickerProps) {
  return (
    <DatePickerPrimitive.DatePicker
      mode="single"
      presentation={presentation}
      locale={locale}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        onValueChange?.(typeof next === "string" ? next : null);
      }}
      {...props}
    >
      <div
        className={cn(
          "flex h-9 w-full items-center overflow-hidden rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
          className,
        )}
      >
        <DatePickerPrimitive.DatePickerInput
          id={id}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-required={ariaRequired}
          aria-describedby={ariaDescribedBy}
          onBlur={onBlur}
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 py-1 text-base outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
        />
        <DatePickerPrimitive.DatePickerTrigger
          aria-label="Apri calendario"
          className="inline-flex h-full w-9 shrink-0 items-center justify-center border-l border-input text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
        >
          <CalendarIcon className="size-4" aria-hidden="true" />
        </DatePickerPrimitive.DatePickerTrigger>
      </div>
      <DatePickerPrimitive.DatePickerContent className="z-50 max-h-(--available-height) overflow-y-auto rounded-xl bg-popover p-3 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none transition-[opacity,scale] duration-150 data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-t-2xl data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:p-4 data-[presentation=sheet]:pb-[max(1rem,env(safe-area-inset-bottom))] data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0">
        <div className="mb-2 flex items-center justify-between gap-2">
          <DatePickerPrimitive.CalendarPrevious
            aria-label="Mese precedente"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </DatePickerPrimitive.CalendarPrevious>
          <DatePickerPrimitive.CalendarHeading className="text-sm font-medium capitalize" />
          <DatePickerPrimitive.CalendarNext
            aria-label="Mese successivo"
            className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </DatePickerPrimitive.CalendarNext>
        </div>
        <DatePickerPrimitive.CalendarGrid className="border-collapse">
          <DatePickerPrimitive.CalendarWeekdays className="grid grid-cols-7 text-center text-xs text-muted-foreground">
            {(index) => (
              <DatePickerPrimitive.CalendarWeekday
                key={index}
                index={index}
                className="flex size-8 items-center justify-center font-normal"
              />
            )}
          </DatePickerPrimitive.CalendarWeekdays>
          <DatePickerPrimitive.CalendarWeeks className="mt-1 grid grid-cols-7 gap-y-0.5">
            {(cell) => (
              <DatePickerPrimitive.CalendarDay
                key={cell.date}
                value={cell.date}
                className="inline-flex size-8 items-center justify-center rounded-md text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-outside:text-muted-foreground/50 data-today:font-semibold data-today:text-primary data-selected:bg-primary data-selected:text-primary-foreground data-disabled:pointer-events-none data-disabled:opacity-30"
              />
            )}
          </DatePickerPrimitive.CalendarWeeks>
        </DatePickerPrimitive.CalendarGrid>
      </DatePickerPrimitive.DatePickerContent>
    </DatePickerPrimitive.DatePicker>
  );
}
