"use client";

import {
  createColorScheme,
  createLocalStorage,
  createPreference,
} from "@ui-sdk/core";
import { usePreference } from "@ui-sdk/react/preferences";

export type AppColorScheme = "system" | "light" | "dark";

export const colorScheme = createColorScheme({
  storage: createLocalStorage("theme"),
  global: true,
});

export const sidebarPreference = createPreference({
  values: ["expanded", "collapsed"] as const,
  defaultValue: "expanded",
  attribute: "data-sidebar",
  storage: createLocalStorage("sidebar_state"),
});

export function useAppTheme() {
  const state = usePreference(colorScheme);
  const setTheme = (next: AppColorScheme) => {
    colorScheme.set(next, { reason: "toggle-press" });
  };

  return {
    theme: state.value,
    resolvedTheme: state.resolved,
    systemTheme: state.system,
    setTheme,
  };
}
