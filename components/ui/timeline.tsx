"use client";

import * as TimelinePrimitive from "@ui-sdk/react/timeline";
import { cn } from "cn";
import * as React from "react";

function Timeline({
  className,
  ...props
}: React.ComponentProps<typeof TimelinePrimitive.Timeline>) {
  return (
    <TimelinePrimitive.Timeline
      className={cn("relative flex flex-col gap-3", className)}
      {...props}
    />
  );
}

function TimelineItem({
  className,
  ...props
}: React.ComponentProps<typeof TimelinePrimitive.TimelineItem>) {
  return (
    <TimelinePrimitive.TimelineItem
      className={cn("relative outline-none", className)}
      {...props}
    />
  );
}

const TimelineMarker = TimelinePrimitive.TimelineMarker;
const TimelineConnector = TimelinePrimitive.TimelineConnector;
const TimelineTitle = TimelinePrimitive.TimelineTitle;
const TimelineTime = TimelinePrimitive.TimelineTime;
const TimelineDescription = TimelinePrimitive.TimelineDescription;

export {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
};
