"use client";

import * as TogglePrimitive from "@ui-sdk/react/toggle";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import * as React from "react";

const toggleVariants = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-transparent hover:bg-muted hover:text-foreground data-pressed:bg-muted data-pressed:text-foreground",
        outline:
          "border border-input bg-card hover:bg-muted dark:not-data-pressed:bg-input/30 dark:not-data-pressed:hover:bg-input/50 hover:text-foreground data-pressed:border-primary/40 data-pressed:bg-muted data-pressed:text-foreground",
        ghost:
          "bg-transparent hover:bg-muted hover:text-foreground data-pressed:text-foreground",
      },
      size: {
        default: "h-8 px-2.5",
        sm: "h-7 px-2 text-xs",
        lg: "h-9 px-3",
        icon: "size-8",
        "icon-sm": "size-7",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Toggle({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Toggle> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Toggle
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  );
}

function ToggleGroup({
  className,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.ToggleGroup>) {
  return (
    <TogglePrimitive.ToggleGroup
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    />
  );
}

const ToggleIcon = TogglePrimitive.ToggleIcon;

export { Toggle, ToggleGroup, ToggleIcon, toggleVariants };
