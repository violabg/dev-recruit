"use client";

import * as TimeInputPrimitive from "@ui-sdk/react/time-input";
import { cn } from "cn";
import { Clock } from "lucide-react";
import * as React from "react";

type TimeInputProps = Omit<
  React.ComponentProps<typeof TimeInputPrimitive.TimeInput>,
  "children"
>;

export function TimeInput({
  hourCycle = 24,
  locale = "it-IT",
  className,
  ...props
}: TimeInputProps) {
  return (
    <TimeInputPrimitive.TimeInput
      hourCycle={hourCycle}
      locale={locale}
      className={cn(
        "inline-flex h-9 w-full items-center gap-0.5 rounded-lg border border-input bg-transparent px-2.5 text-base transition-colors outline-none focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:data-invalid:border-destructive/50 dark:data-invalid:ring-destructive/40 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          <span className="inline-flex items-center">
            {state.segments.map((segment, index) => (
              <TimeInputPrimitive.TimeInputSegment
                key={
                  segment.type === "literal"
                    ? `literal-${segment.text}-${index}`
                    : segment.type
                }
                segment={segment}
                className="rounded px-0.5 py-0.5 text-center tabular-nums outline-none focus:bg-primary focus:text-primary-foreground data-empty:text-muted-foreground data-[type=literal]:px-0 data-[type=literal]:text-muted-foreground"
              />
            ))}
          </span>
          <Clock
            className="ml-auto size-4 shrink-0 pointer-events-none text-muted-foreground"
            aria-hidden="true"
          />
        </>
      )}
    </TimeInputPrimitive.TimeInput>
  );
}
