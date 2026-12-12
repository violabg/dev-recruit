"use client";

import * as ToolbarPrimitive from "@ui-sdk/react/toolbar";
import { cn } from "cn";
import * as React from "react";

function Toolbar({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.Toolbar>) {
  return (
    <ToolbarPrimitive.Toolbar
      className={cn("inline-flex items-center gap-1", className)}
      {...props}
    />
  );
}

function ToolbarButton({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.ToolbarButton>) {
  return (
    <ToolbarPrimitive.ToolbarButton className={cn(className)} {...props} />
  );
}

function ToolbarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive.ToolbarSeparator>) {
  return (
    <ToolbarPrimitive.ToolbarSeparator
      className={cn("mx-1 h-4 w-px bg-border", className)}
      {...props}
    />
  );
}

const ToolbarGroup = ToolbarPrimitive.ToolbarGroup;
const ToolbarLink = ToolbarPrimitive.ToolbarLink;
const ToolbarInput = ToolbarPrimitive.ToolbarInput;

export {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarInput,
  ToolbarLink,
  ToolbarSeparator,
};
