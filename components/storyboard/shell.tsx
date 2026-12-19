"use client";

import { STORY_GROUPS } from "@/components/storyboard/groups";
import {
  SURFACES,
  THEMES,
  updateSettings,
  useSettings,
} from "@/components/storyboard/settings";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { cn } from "cn";
import { useRef } from "react";

const GROUP_ENTRIES = [{ id: "all", title: "Tutto" }, ...STORY_GROUPS];

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground text-sm">{label}</span>
      <SegmentedControl
        aria-label={label}
        value={value}
        onValueChange={(next) => {
          const option = options.find((item) => item.value === next);
          if (option) onChange(option.value);
        }}
      >
        <SegmentedControlIndicator />
        {options.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value}>
            {option.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </div>
  );
}

/**
 * Storyboard shell: the controls, and one frame per theme. The frames are
 * separate documents because the theme is a class on <html>, which dialogs,
 * menus and toasts read too. They scroll together.
 */
export function StoryboardShell() {
  const { theme, surface, group } = useSettings();
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({});

  const syncScroll = (from: string) => {
    const source = frames.current[from]?.contentWindow;
    source?.addEventListener(
      "scroll",
      () => {
        // Only the frame under the pointer leads, or the two would chase each other
        if (!frames.current[from]?.matches(":hover")) return;
        for (const [name, frame] of Object.entries(frames.current)) {
          if (name !== from) {
            frame?.contentWindow?.scrollTo({
              top: source.scrollY,
              behavior: "instant",
            });
          }
        }
      },
      { passive: true },
    );
  };

  return (
    <div className="flex flex-col h-dvh">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 bg-band px-4 py-3 border-b">
        <h1 className="font-title text-heading text-xl">Storyboard</h1>
        <Choice
          label="Tema"
          options={THEMES}
          value={theme}
          onChange={(next) => updateSettings({ theme: next })}
        />
        <Choice
          label="Sfondo"
          options={SURFACES}
          value={surface}
          onChange={(next) => updateSettings({ surface: next })}
        />
      </header>
      <div className="flex flex-1 min-h-0">
        <nav
          aria-label="Gruppi di componenti"
          className="flex flex-col gap-0.5 p-3 border-r w-48 overflow-y-auto shrink-0"
        >
          {GROUP_ENTRIES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-current={group === entry.id ? "true" : undefined}
              onClick={() => updateSettings({ group: entry.id })}
              className={cn(
                "px-3 py-1.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-sm text-left transition-colors",
                group === entry.id
                  ? "bg-primary/10 font-semibold text-primary-ink"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {entry.title}
            </button>
          ))}
        </nav>
        {(["light", "dark"] as const)
          .filter((name) => theme === "both" || theme === name)
          .map((name) => (
            <iframe
              key={name}
              ref={(node) => {
                frames.current[name] = node;
              }}
              src={`/storyboard/${name}`}
              title={name === "light" ? "Tema chiaro" : "Tema scuro"}
              onLoad={() => syncScroll(name)}
              className="flex-1 border-r min-w-0"
            />
          ))}
      </div>
    </div>
  );
}
