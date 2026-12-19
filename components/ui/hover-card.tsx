"use client";

import * as HoverCardPrimitive from "@ui-sdk/react/hover-card";
import { cn } from "cn";
import * as React from "react";

const HoverCard = HoverCardPrimitive.HoverCard;
const HoverCardTrigger = HoverCardPrimitive.HoverCardTrigger;
const HoverCardArrow = HoverCardPrimitive.HoverCardArrow;
const createHoverCardController = HoverCardPrimitive.createHoverCardController;

function HoverCardContent({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentProps<typeof HoverCardPrimitive.HoverCardContent>) {
  return (
    <HoverCardPrimitive.HoverCardContent
      sideOffset={sideOffset}
      className={cn(
        "z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border bg-popover p-3 text-xs text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none origin-(--transform-origin) transition-[opacity,scale] duration-150 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export {
  createHoverCardController,
  HoverCard,
  HoverCardArrow,
  HoverCardContent,
  HoverCardTrigger,
};
