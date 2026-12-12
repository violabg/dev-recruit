"use client";

import * as ListboxPrimitive from "@ui-sdk/react/listbox";
import { cn } from "cn";
import { Check } from "lucide-react";
import * as React from "react";

const Listbox = ListboxPrimitive.Listbox;

function ListboxItem<T = string>({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof ListboxPrimitive.ListboxItem>,
  "value"
> & { value: T }) {
  return (
    <ListboxPrimitive.ListboxItem<T>
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors outline-none select-none hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 data-selected:border-primary/50 data-selected:bg-primary/5 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function ListboxItemIndicator({
  className,
  children,
  ...props
}: React.ComponentProps<typeof ListboxPrimitive.ListboxItemIndicator>) {
  return (
    <ListboxPrimitive.ListboxItemIndicator
      className={cn(
        "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-primary bg-primary text-primary-foreground",
        className,
      )}
      {...props}
    >
      {children ?? <Check className="size-3" aria-hidden="true" />}
    </ListboxPrimitive.ListboxItemIndicator>
  );
}

export { Listbox, ListboxItem, ListboxItemIndicator };
