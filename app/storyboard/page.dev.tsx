import { StoryboardShell } from "@/components/storyboard/shell";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Storyboard · DevRecruit" };

/**
 * Internal review page of the UI components. `.dev.tsx` pages are routes in
 * development only (`pageExtensions` in next.config.ts).
 */
export default function StoryboardPage() {
  return <StoryboardShell />;
}
