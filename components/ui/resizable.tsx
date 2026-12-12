"use client";

import * as ResizablePrimitive from "@ui-sdk/react/resizable";
import { cn } from "cn";
import { GripHorizontal, GripVertical } from "lucide-react";
import * as React from "react";

function Resizable({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.Resizable>) {
  return (
    <ResizablePrimitive.Resizable
      orientation={orientation}
      className={cn(
        "flex h-full w-full data-[orientation=vertical]:flex-col",
        className,
      )}
      {...props}
    />
  );
}

function ResizablePanel({
  className,
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.ResizablePanel>) {
  return (
    <ResizablePrimitive.ResizablePanel
      className={cn("min-h-0 min-w-0 overflow-auto", className)}
      {...props}
    />
  );
}

function ResizableHandle({
  className,
  withHandle = true,
  ...props
}: React.ComponentProps<typeof ResizablePrimitive.ResizableHandle> & {
  withHandle?: boolean;
}) {
  return (
    <ResizablePrimitive.ResizableHandle
      className={cn(
        "group relative flex items-center justify-center bg-border transition-colors hover:bg-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[orientation=horizontal]:w-1.5 data-[orientation=horizontal]:cursor-col-resize data-[orientation=vertical]:h-2 data-[orientation=vertical]:cursor-row-resize",
        className,
      )}
      {...props}
    >
      {withHandle && (
        <span
          aria-hidden="true"
          className="flex items-center justify-center rounded-sm border bg-background px-1 py-0.5 text-muted-foreground shadow-xs"
        >
          <GripVertical className="hidden size-3 group-data-[orientation=horizontal]:block" />
          <GripHorizontal className="hidden size-3 group-data-[orientation=vertical]:block" />
        </span>
      )}
    </ResizablePrimitive.ResizableHandle>
  );
}

export { Resizable, ResizableHandle, ResizablePanel };
