"use client";

import * as NumberInputPrimitive from "@ui-sdk/react/number-input";
import { cn } from "cn";
import { Minus, Plus } from "lucide-react";
import * as React from "react";

const NumberInput = NumberInputPrimitive.NumberInput;

function NumberInputGroup({
  className,
  ...props
}: React.ComponentProps<typeof NumberInputPrimitive.NumberInputGroup>) {
  return (
    <NumberInputPrimitive.NumberInputGroup
      className={cn(
        "flex h-9 w-full items-center overflow-hidden rounded-lg border border-input bg-transparent transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 data-disabled:opacity-50 dark:bg-input/30 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  );
}

function NumberInputControl({
  className,
  ...props
}: React.ComponentProps<typeof NumberInputPrimitive.NumberInputControl>) {
  return (
    <NumberInputPrimitive.NumberInputControl
      className={cn(
        "h-full min-w-0 flex-1 bg-transparent px-2.5 py-1 text-base tabular-nums outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-sm",
        className,
      )}
      {...props}
    />
  );
}

function NumberInputDecrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof NumberInputPrimitive.NumberInputDecrement>) {
  return (
    <NumberInputPrimitive.NumberInputDecrement
      aria-label="Diminuisci"
      className={cn(
        "inline-flex h-full w-8 shrink-0 items-center justify-center border-r border-input text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children ?? <Minus className="size-3.5" aria-hidden="true" />}
    </NumberInputPrimitive.NumberInputDecrement>
  );
}

function NumberInputIncrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof NumberInputPrimitive.NumberInputIncrement>) {
  return (
    <NumberInputPrimitive.NumberInputIncrement
      aria-label="Aumenta"
      className={cn(
        "inline-flex h-full w-8 shrink-0 items-center justify-center border-l border-input text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children ?? <Plus className="size-3.5" aria-hidden="true" />}
    </NumberInputPrimitive.NumberInputIncrement>
  );
}

export {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
};
