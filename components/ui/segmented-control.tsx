"use client";

import * as SegmentedControlPrimitive from "@ui-sdk/react/segmented-control";
import {
  switchPillCustomClass,
  switchTrackCustomClass,
} from "@/components/ui/ui-customizations";
import { cn } from "cn";
import * as React from "react";

function SegmentedControl({
  className,
  ...props
}: React.ComponentProps<typeof SegmentedControlPrimitive.SegmentedControl>) {
  return (
    <SegmentedControlPrimitive.SegmentedControl
      className={cn(
        "relative isolate inline-flex h-9 items-center rounded-lg p-1 text-muted-foreground",
        switchTrackCustomClass,
        className,
      )}
      {...props}
    />
  );
}

function SegmentedControlIndicator({
  className,
  ...props
}: React.ComponentProps<
  typeof SegmentedControlPrimitive.SegmentedControlIndicator
>) {
  return (
    <SegmentedControlPrimitive.SegmentedControlIndicator
      className={cn(
        "pointer-events-none absolute -z-10 top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-md transition-[top,left,width,height] duration-200 not-data-visible:opacity-0 motion-reduce:transition-none dark:bg-input/40",
        switchPillCustomClass,
        className,
      )}
      {...props}
    />
  );
}

function SegmentedControlItem({
  className,
  ...props
}: React.ComponentProps<
  typeof SegmentedControlPrimitive.SegmentedControlItem
>) {
  return (
    <SegmentedControlPrimitive.SegmentedControlItem
      className={cn(
        "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-checked:text-foreground disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem };
