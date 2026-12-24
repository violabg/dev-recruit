"use client";

import { Button } from "@/components/ui/button";
import { Loader2, RotateCcw } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

/** A button that brings demo data back: off while a reset or a page opening is under way */
export function DemoResetButton({
  isResetting,
  isNavigating,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "children"> & {
  isResetting: boolean;
  isNavigating: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      disabled={isResetting || isNavigating}
      {...props}
    >
      {isResetting ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <RotateCcw className="size-3.5" />
      )}
      {children}
    </Button>
  );
}
