"use client";

import { guideHref, type GuideSectionId } from "@/components/guide/sections";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "cn";
import { CircleHelp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type HelpTipProps = {
  /** Short Italian explanation shown on hover/focus */
  text: ReactNode;
  /** Accessible name of the icon trigger */
  label?: string;
  /** Optional deep link into `/guida#<section>` when clicked */
  guideSection?: GuideSectionId;
  /** Wider tooltip for multi-line lists (e.g. role summary) */
  wide?: boolean;
  className?: string;
};

/**
 * Unobtrusive contextual help icon (`?`): shows a brief explanation on hover
 * or keyboard focus, and optionally links to the matching `/guida` section.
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

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          guideSection ? (
            <Link
              href={guideHref(guideSection)}
              aria-label={label}
              className={triggerClass}
            />
          ) : (
            <button type="button" aria-label={label} className={triggerClass} />
          )
        }
      >
        <CircleHelp className="size-3.5" aria-hidden />
      </TooltipTrigger>
      <TooltipContent
        className={cn(
          "flex-col items-start gap-1 text-left font-normal leading-snug",
          wide && "max-w-sm py-2",
        )}
      >
        <div>{text}</div>
        {guideSection && (
          <span className="opacity-75 text-[11px]">
            Clicca per aprire la guida
          </span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
