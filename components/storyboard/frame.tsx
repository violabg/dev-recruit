"use client";

import {
  STORY_GROUPS,
  type StoryGroupId,
} from "@/components/storyboard/groups";
import { SURFACES, useSettings } from "@/components/storyboard/settings";
import { BlockStories } from "@/components/storyboard/stories/blocks";
import { ButtonStories } from "@/components/storyboard/stories/buttons";
import { ChoiceStories } from "@/components/storyboard/stories/choices";
import { DataStories } from "@/components/storyboard/stories/data";
import { FeedbackStories } from "@/components/storyboard/stories/feedback";
import { FieldStories } from "@/components/storyboard/stories/fields";
import { FormStories } from "@/components/storyboard/stories/forms";
import { FoundationStories } from "@/components/storyboard/stories/foundations";
import { NavigationStories } from "@/components/storyboard/stories/navigation";
import { OverlayStories } from "@/components/storyboard/stories/overlays";
import { cn } from "cn";
import {
  useLayoutEffect,
  useSyncExternalStore,
  type ComponentType,
} from "react";

const STORIES: Record<StoryGroupId, ComponentType> = {
  foundations: FoundationStories,
  buttons: ButtonStories,
  fields: FieldStories,
  choices: ChoiceStories,
  forms: FormStories,
  overlays: OverlayStories,
  navigation: NavigationStories,
  data: DataStories,
  feedback: FeedbackStories,
  blocks: BlockStories,
};

/**
 * Holds one theme on this document only. The app's theme choice is shared by
 * every document through localStorage, so it is never written here: the class
 * is put back whenever the theme provider changes it.
 */
function useFixedTheme(theme: "light" | "dark") {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const other = theme === "light" ? "dark" : "light";
    const apply = () => {
      if (!root.classList.contains(theme)) root.classList.add(theme);
      if (root.classList.contains(other)) root.classList.remove(other);
      if (root.getAttribute("data-color-scheme") !== theme) {
        root.setAttribute("data-color-scheme", theme);
      }
      if (root.style.colorScheme !== theme) root.style.colorScheme = theme;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, {
      attributeFilter: ["class", "style", "data-color-scheme"],
    });
    return () => observer.disconnect();
  }, [theme]);
}

const subscribeNever = () => () => {};

/**
 * Every story in one theme, on the surface chosen in the shell. Rendered in
 * the browser only: date fields read today's date, and the theme is set here.
 */
export function StoryboardFrame({ theme }: { theme: "light" | "dark" }) {
  useFixedTheme(theme);
  const { surface, group } = useSettings();
  const inBrowser = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  if (!inBrowser) return null;

  const groups = STORY_GROUPS.filter(({ id }) => id === group);

  return (
    <main
      className={cn(
        "@container/page p-6 min-h-dvh",
        SURFACES.find(({ value }) => value === surface)?.className,
      )}
    >
      {(groups.length > 0 ? groups : STORY_GROUPS).map(({ id, title }) => {
        const Stories = STORIES[id];
        return (
          <section key={id} aria-labelledby={`group-${id}`} className="mb-10">
            <h2
              id={`group-${id}`}
              className="mb-5 font-title text-2xl text-heading"
            >
              {title}
            </h2>
            <Stories />
          </section>
        );
      })}
    </main>
  );
}
