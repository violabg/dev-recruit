"use client";

import * as DatePickerPrimitive from "@ui-sdk/react/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "cn";
import { CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";

const DEFAULT_MIN_YEAR = 1930;

function fallbackYearMonth(
  value?: string | null,
  defaultValue?: string | null,
  month?: string,
  defaultMonth?: string,
): string {
  const candidate = month ?? defaultMonth ?? value ?? defaultValue;
  if (candidate && /^\d{4}-\d{2}/.test(candidate)) {
    return candidate.slice(0, 7);
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function parseYearMonth(ym: string): { year: number; month: number } {
  const [y, m] = ym.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: y, month: m };
}

function clampMonthForYear(
  year: number,
  month: number,
  min?: string,
  max?: string,
): number {
  let clamped = month;
  if (min && /^\d{4}-\d{2}/.test(min)) {
    const minY = Number(min.slice(0, 4));
    const minM = Number(min.slice(5, 7));
    if (year === minY && clamped < minM) clamped = minM;
  }
  if (max && /^\d{4}-\d{2}/.test(max)) {
    const maxY = Number(max.slice(0, 4));
    const maxM = Number(max.slice(5, 7));
    if (year === maxY && clamped > maxM) clamped = maxM;
  }
  return clamped;
}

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
  controller: externalController,
  month: controlledMonth,
  defaultMonth,
  onMonthChange,
  onOpenChange,
  min,
  max,
  ...props
}: SingleDatePickerProps) {
  const [internalController] = React.useState(() =>
    DatePickerPrimitive.createDatePickerController(),
  );
  const controller = externalController ?? internalController;

  const [displayedMonth, setDisplayedMonth] = React.useState(() =>
    fallbackYearMonth(value, defaultValue, controlledMonth, defaultMonth),
  );

  const activeMonth = controlledMonth ?? displayedMonth;
  const { year: activeYear, month: activeMonthNum } =
    parseYearMonth(activeMonth);

  const monthItems = React.useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, {
      month: "long",
      timeZone: "UTC",
    });
    const minY = min && /^\d{4}-\d{2}/.test(min) ? Number(min.slice(0, 4)) : null;
    const minM = min && /^\d{4}-\d{2}/.test(min) ? Number(min.slice(5, 7)) : null;
    const maxY = max && /^\d{4}-\d{2}/.test(max) ? Number(max.slice(0, 4)) : null;
    const maxM = max && /^\d{4}-\d{2}/.test(max) ? Number(max.slice(5, 7)) : null;

    return Array.from({ length: 12 }, (_, index) => {
      const m = index + 1;
      const raw = fmt.format(new Date(Date.UTC(2026, index, 1)));
      const label = raw.charAt(0).toUpperCase() + raw.slice(1);
      const disabled =
        (minY !== null && minM !== null && (activeYear < minY || (activeYear === minY && m < minM))) ||
        (maxY !== null && maxM !== null && (activeYear > maxY || (activeYear === maxY && m > maxM)));
      return {
        value: String(m).padStart(2, "0"),
        label,
        disabled,
      };
    });
  }, [locale, activeYear, min, max]);

  const yearItems = React.useMemo(() => {
    const currentYear = new Date().getFullYear();
    const minYear =
      min && /^\d{4}/.test(min) ? Number(min.slice(0, 4)) : DEFAULT_MIN_YEAR;
    const maxYear =
      max && /^\d{4}/.test(max) ? Number(max.slice(0, 4)) : currentYear + 10;
    const start = Math.min(minYear, activeYear);
    const end = Math.max(maxYear, activeYear);

    const years: { value: string; label: string }[] = [];
    for (let y = start; y <= end; y++) {
      const s = String(y);
      years.push({ value: s, label: s });
    }
    return years;
  }, [min, max, activeYear]);

  const handleSelectMonth = (nextMonthStr: string | null) => {
    if (!nextMonthStr) return;
    const target = `${activeYear}-${nextMonthStr}`;
    setDisplayedMonth(target);
    controller.setMonth(target);
  };

  const handleSelectYear = (nextYearStr: string | null) => {
    if (!nextYearStr) return;
    const nextYear = Number(nextYearStr);
    if (!Number.isFinite(nextYear)) return;
    const clampedMonth = clampMonthForYear(nextYear, activeMonthNum, min, max);
    const target = `${nextYear}-${String(clampedMonth).padStart(2, "0")}`;
    setDisplayedMonth(target);
    controller.setMonth(target);
  };

  return (
    <DatePickerPrimitive.DatePicker
      mode="single"
      controller={controller}
      presentation={presentation}
      locale={locale}
      value={value}
      defaultValue={defaultValue}
      month={controlledMonth}
      defaultMonth={defaultMonth}
      min={min}
      max={max}
      onMonthChange={(next, details) => {
        setDisplayedMonth(next);
        onMonthChange?.(next, details);
      }}
      onOpenChange={(open, details) => {
        if (open) {
          const current = controller.getMonth();
          if (current) {
            setDisplayedMonth(current);
          } else {
            setDisplayedMonth(
              fallbackYearMonth(
                value,
                defaultValue,
                controlledMonth,
                defaultMonth,
              ),
            );
          }
        }
        onOpenChange?.(open, details);
      }}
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
      <DatePickerPrimitive.DatePickerContent className="z-50 m-0 w-fit max-w-(--available-width) max-h-(--available-height) overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none transition-[opacity,scale] duration-150 data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-t-2xl data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:p-4 data-[presentation=sheet]:pb-[max(1rem,env(safe-area-inset-bottom))] data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0">
        <div className="mb-2 flex items-center justify-between gap-1.5">
          <DatePickerPrimitive.CalendarPrevious
            aria-label="Mese precedente"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </DatePickerPrimitive.CalendarPrevious>
          <DatePickerPrimitive.CalendarHeading className="sr-only" />
          <div className="flex items-center gap-1">
            <Select
              presentation="popover"
              items={monthItems}
              value={String(activeMonthNum).padStart(2, "0")}
              onValueChange={handleSelectMonth}
            >
              <SelectTrigger
                size="sm"
                aria-label="Seleziona mese"
                className="w-28 px-2 text-xs font-medium"
              >
                <SelectValue className="block min-w-0 truncate" />
              </SelectTrigger>
              <SelectContent
                align="start"
                alignItemWithTrigger={false}
                className="max-h-56 min-w-32"
              >
                {monthItems.map((item) => (
                  <SelectItem
                    key={item.value}
                    value={item.value}
                    disabled={item.disabled}
                  >
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              presentation="popover"
              items={yearItems}
              value={String(activeYear)}
              onValueChange={handleSelectYear}
            >
              <SelectTrigger
                size="sm"
                aria-label="Seleziona anno"
                className="w-[4.5rem] px-2 text-xs font-medium tabular-nums"
              >
                <SelectValue className="block min-w-0 truncate" />
              </SelectTrigger>
              <SelectContent
                align="start"
                alignItemWithTrigger={false}
                className="max-h-56 min-w-20"
              >
                {yearItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DatePickerPrimitive.CalendarNext
            aria-label="Mese successivo"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </DatePickerPrimitive.CalendarNext>
        </div>
        <DatePickerPrimitive.CalendarGrid className="w-full border-separate border-spacing-0.5">
          <DatePickerPrimitive.CalendarWeekdays>
            {(index) => (
              <DatePickerPrimitive.CalendarWeekday
                key={index}
                index={index}
                className="h-8 w-8 p-0 text-center align-middle text-xs font-normal text-muted-foreground"
              />
            )}
          </DatePickerPrimitive.CalendarWeekdays>
          <DatePickerPrimitive.CalendarWeeks>
            {(cell) => (
              <DatePickerPrimitive.CalendarDay
                key={cell.date}
                value={cell.date}
                className="size-8 cursor-pointer select-none rounded-md p-0 text-center align-middle text-sm tabular-nums transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-outside:text-muted-foreground/50 data-today:font-semibold data-today:text-primary data-selected:bg-primary data-selected:text-primary-foreground data-selected:hover:bg-primary data-disabled:pointer-events-none data-disabled:opacity-30"
              />
            )}
          </DatePickerPrimitive.CalendarWeeks>
        </DatePickerPrimitive.CalendarGrid>
      </DatePickerPrimitive.DatePickerContent>
    </DatePickerPrimitive.DatePicker>
  );
}
