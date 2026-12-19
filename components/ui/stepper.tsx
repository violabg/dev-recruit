"use client";

import * as StepperPrimitive from "@ui-sdk/react/stepper";
import { cn } from "cn";
import * as React from "react";

function Stepper({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.Stepper>) {
  return (
    <StepperPrimitive.Stepper
      className={cn("flex flex-col gap-4", className)}
      {...props}
    />
  );
}

function StepperList({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperList>) {
  return (
    <StepperPrimitive.StepperList
      className={cn(
        "flex items-center gap-2 data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
        className,
      )}
      {...props}
    />
  );
}

function StepperItem({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperItem>) {
  return (
    <StepperPrimitive.StepperItem
      className={cn("flex items-center gap-2", className)}
      {...props}
    />
  );
}

function StepperTrigger({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperTrigger>) {
  return (
    <StepperPrimitive.StepperTrigger
      className={cn(
        "inline-flex items-center gap-2 rounded-md text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed data-disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

function StepperIndicator({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperIndicator>) {
  return (
    <StepperPrimitive.StepperIndicator
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors",
        "border-border bg-background text-muted-foreground",
        "data-current:border-primary data-current:bg-primary data-current:text-primary-foreground",
        "data-complete:border-primary/40 data-complete:bg-primary/15 data-complete:text-primary",
        className,
      )}
      {...props}
    />
  );
}

function StepperTitle({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperTitle>) {
  return (
    <StepperPrimitive.StepperTitle
      className={cn(
        "text-xs font-medium text-muted-foreground data-current:text-foreground data-complete:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function StepperDescription({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperDescription>) {
  return (
    <StepperPrimitive.StepperDescription
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

function StepperSeparator({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperSeparator>) {
  return (
    <StepperPrimitive.StepperSeparator
      className={cn(
        "h-px flex-1 bg-border data-complete:bg-primary/50 data-[orientation=vertical]:h-4 data-[orientation=vertical]:w-px data-[orientation=vertical]:flex-none",
        className,
      )}
      {...props}
    />
  );
}

function StepperPanel({
  className,
  ...props
}: React.ComponentProps<typeof StepperPrimitive.StepperPanel>) {
  return (
    <StepperPrimitive.StepperPanel className={cn(className)} {...props} />
  );
}

const StepperNext = StepperPrimitive.StepperNext;
const StepperPrevious = StepperPrimitive.StepperPrevious;
const createStepperController = StepperPrimitive.createStepperController;

export {
  createStepperController,
  Stepper,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperNext,
  StepperPanel,
  StepperPrevious,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
};
