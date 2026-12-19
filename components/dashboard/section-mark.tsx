"use client";

import { SpindoxSegno } from "@/components/brand/spindox";
import {
  NAV_BY_ACTOR,
  SECTIONS,
  type Section,
} from "@/components/dashboard/sections";
import { cn } from "cn";
import { usePathname } from "next/navigation";

/** Longest href first, so `/admin/path-templates` wins over `/admin`. */
const BY_HREF = Object.values(SECTIONS).sort(
  (a, b) => b.href.length - a.href.length,
);

/** Sidebar group of each section: the eyebrow of a section's main page. */
const GROUP_OF = new Map<string, string | undefined>();
for (const groups of Object.values(NAV_BY_ACTOR)) {
  for (const group of groups) {
    for (const item of group.items) {
      if (!GROUP_OF.has(item.key)) {
        GROUP_OF.set(item.key, group.label);
      }
    }
  }
}

function sectionFor(pathname: string): Section {
  return (
    BY_HREF.find(
      (s) => pathname === s.href || pathname.startsWith(`${s.href}/`),
    ) ??
    (pathname.startsWith("/admin")
      ? SECTIONS.adminHome
      : undefined) ??
    (pathname.startsWith("/dashboard/settings") ? SECTIONS.settings : undefined) ??
    SECTIONS.overview
  );
}

/** Height kept while the pathname is read, so the title does not jump. */
export function SectionMarkPlaceholder() {
  return <div aria-hidden className="mb-2 h-6" />;
}

/**
 * Section identity in the header band, from the URL: the Spindox segno in the
 * section's hue, above the title as the brand sets its headings, an eyebrow,
 * and a thin line of the same hue that closes the band (positioned against
 * it). On a section's main page the eyebrow names the sidebar group; on an
 * inner page it names the section.
 */
export function SectionMark() {
  const pathname = usePathname();
  const section = sectionFor(pathname);
  const isMain = pathname === section.href;
  const label = isMain
    ? (GROUP_OF.get(section.key) ?? section.label)
    : section.label;

  return (
    <div className={cn("flex items-center gap-3 mb-2 h-6", section.text)}>
      <SpindoxSegno />
      <span className="font-semibold text-sm">{label}</span>
      <span aria-hidden className="-bottom-px absolute inset-x-0 bg-current h-0.5" />
    </div>
  );
}
