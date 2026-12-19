"use client";

import { guideHref, type GuideSectionId } from "@/components/guide/sections";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "cn";
import { CircleHelp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type HelpTipProps = {
  /** Short Italian explanation shown on hover/focus/click */
  text: ReactNode;
  /** Accessible name of the icon trigger */
  label?: string;
  /** Optional deep link into `/guida#<section>` when clicked */
  guideSection?: GuideSectionId;
  /** Wider card for multi-line lists (e.g. role summary) */
  wide?: boolean;
  className?: string;
};

/**
 * Contextual help icon (`?`): renders a `HoverCard` when linked to a `/guida`
 * section (so the trigger stays a normal link with preview on hover/focus) and
 * a non-modal `Popover` (`openOnHover`) for standalone help triggers.
 */
export function HelpTip({
  text,
  label = "Aiuto",
  guideSection,
  wide = false,
  className,
}: HelpTipProps) {
  const triggerClass = cn(
    "inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors align-middle",
    className,
  );
  const contentClass = cn(
    "flex flex-col items-start gap-1 text-left font-normal leading-snug w-auto max-w-xs py-2",
    wide && "max-w-sm",
  );

  if (guideSection) {
    const href = guideHref(guideSection);
    return (
      <HoverCard delay={250} closeDelay={150}>
        <HoverCardTrigger
          href={href}
          aria-label={label}
          className={triggerClass}
          render={<Link href={href} />}
        >
          <CircleHelp className="size-3.5" aria-hidden />
        </HoverCardTrigger>
        <HoverCardContent className={contentClass}>
          <div>{text}</div>
          <span className="text-[11px] text-muted-foreground">
            Clicca per aprire la guida
          </span>
        </HoverCardContent>
      </HoverCard>
    );
  }

  return (
    <Popover openOnHover delay={250} closeDelay={150} modal={false}>
      <PopoverTrigger
        aria-label={label}
        className={triggerClass}
        render={<button type="button" />}
      >
        <CircleHelp className="size-3.5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        initialFocus="none"
        finalFocus="none"
        className={contentClass}
      >
        <div>{text}</div>
      </PopoverContent>
    </Popover>
  );
}
