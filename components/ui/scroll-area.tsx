"use client";

import * as ScrollAreaPrimitive from "@ui-sdk/react/scroll-area";
import { cn } from "cn";
import * as React from "react";

function ScrollArea({
  className,
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollArea>) {
  return (
    <ScrollAreaPrimitive.ScrollArea
      className={cn("relative overflow-hidden", className)}
      {...props}
    />
  );
}

function ScrollAreaViewport({
  className,
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaViewport>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaViewport
      className={cn("size-full rounded-[inherit] outline-none", className)}
      {...props}
    />
  );
}

function ScrollAreaContent({
  className,
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaContent>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaContent
      className={cn("min-w-full", className)}
      {...props}
    />
  );
}

function ScrollAreaScrollbar({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      orientation={orientation}
      className={cn(
        "pointer-events-none flex touch-none select-none p-0.5 opacity-0 transition-opacity duration-150 data-visible:pointer-events-auto data-visible:opacity-100",
        orientation === "vertical" &&
          "absolute inset-y-0 right-0 w-2.5 flex-col",
        orientation === "horizontal" &&
          "absolute inset-x-0 bottom-0 h-2.5 flex-row",
        className,
      )}
      {...props}
    />
  );
}

function ScrollAreaThumb({
  className,
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaThumb>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaThumb
      className={cn(
        "relative flex-1 rounded-full bg-muted-foreground/35 transition-colors hover:bg-muted-foreground/55 data-dragging:bg-muted-foreground/70",
        className,
      )}
      {...props}
    />
  );
}

const ScrollAreaCorner = ScrollAreaPrimitive.ScrollAreaCorner;
const ScrollAreaScrollToEnd = ScrollAreaPrimitive.ScrollAreaScrollToEnd;
const createScrollAreaController =
  ScrollAreaPrimitive.createScrollAreaController;

export {
  createScrollAreaController,
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaCorner,
  ScrollAreaScrollbar,
  ScrollAreaScrollToEnd,
  ScrollAreaThumb,
  ScrollAreaViewport,
};
