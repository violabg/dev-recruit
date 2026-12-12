"use client";

import * as MeterPrimitive from "@ui-sdk/react/meter";
import { cn } from "cn";
import * as React from "react";

function Meter({
  className,
  ...props
}: React.ComponentProps<typeof MeterPrimitive.Meter>) {
  return (
    <MeterPrimitive.Meter
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    />
  );
}

function MeterLabel({
  className,
  ...props
}: React.ComponentProps<typeof MeterPrimitive.MeterLabel>) {
  return (
    <MeterPrimitive.MeterLabel
      className={cn("text-sm font-medium", className)}
      {...props}
    />
  );
}

function MeterValue({
  className,
  ...props
}: React.ComponentProps<typeof MeterPrimitive.MeterValue>) {
  return (
    <MeterPrimitive.MeterValue
      className={cn("text-sm font-semibold tabular-nums", className)}
      {...props}
    />
  );
}

function MeterTrack({
  className,
  ...props
}: React.ComponentProps<typeof MeterPrimitive.MeterTrack>) {
  return (
    <MeterPrimitive.MeterTrack
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-muted",
        className,
      )}
      {...props}
    />
  );
}

function MeterIndicator({
  className,
  ...props
}: React.ComponentProps<typeof MeterPrimitive.MeterIndicator>) {
  return (
    <MeterPrimitive.MeterIndicator
      className={cn("h-full rounded-full bg-primary transition-all", className)}
      {...props}
    />
  );
}

export { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue };
