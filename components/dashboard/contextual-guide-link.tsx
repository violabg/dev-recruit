"use client";

import { guideHref, type GuideSectionId } from "@/components/guide/sections";
import { buttonVariants } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CircleHelp } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

function guideSectionFor(pathname: string): GuideSectionId | null {
  if (pathname.startsWith("/dashboard/sessions")) return "colloquio";
  if (/^\/dashboard\/applications\/[^/]+\/decision/.test(pathname)) {
    return "decisione";
  }
  if (pathname.startsWith("/dashboard/applications")) return "candidatura";
  if (pathname.startsWith("/dashboard/positions")) return "posizione";
  if (pathname.startsWith("/dashboard/candidates")) return "arrivo";
  if (pathname.startsWith("/dashboard/agenda")) return "giorno-per-giorno";
  if (
    pathname.startsWith("/dashboard/exercises") ||
    pathname.startsWith("/dashboard/presets")
  ) {
    return "posizione";
  }
  if (pathname.startsWith("/admin")) return "mappa";
  if (pathname === "/dashboard") return "giorno-per-giorno";
  return null;
}

/**
 * Header link to the in-app guide: jumps directly to the section matching the
 * current page so newcomers land on the relevant instructions right away.
 */
export function ContextualGuideLink() {
  const pathname = usePathname();
  const section = guideSectionFor(pathname);
  const href: Route = section ? guideHref(section) : "/guida";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href={href}
            title="Guida operativa"
            aria-label="Apri la guida operativa"
            className={buttonVariants({
              variant: "ghost",
              size: "icon-sm",
              className: "text-muted-foreground",
            })}
          />
        }
      >
        <CircleHelp className="size-[1.2rem]" aria-hidden />
      </TooltipTrigger>
      <TooltipContent>Apri la guida per questa sezione</TooltipContent>
    </Tooltip>
  );
}
