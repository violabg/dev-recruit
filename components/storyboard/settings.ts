"use client";

import { useSyncExternalStore } from "react";

/**
 * What the storyboard shows, shared by the shell and its two frames. It lives
 * in localStorage: a write in the shell reaches the frames through the
 * `storage` event, and the choice survives a reload.
 */

export const SURFACES = [
  { value: "page", label: "Pagina", className: "bg-background" },
  { value: "card", label: "Scheda", className: "bg-card" },
  { value: "muted", label: "Tenue", className: "bg-muted" },
  { value: "accent", label: "Accento", className: "bg-accent" },
  { value: "popover", label: "Popover", className: "bg-popover" },
  {
    value: "brand",
    label: "Verde brand",
    className: "dark bg-brand-green text-foreground",
  },
] as const;

export const THEMES = [
  { value: "both", label: "Affiancati" },
  { value: "light", label: "Chiaro" },
  { value: "dark", label: "Scuro" },
] as const;

export type StoryboardSettings = {
  theme: (typeof THEMES)[number]["value"];
  surface: (typeof SURFACES)[number]["value"];
  /** Group id, or "all" */
  group: string;
};

const KEY = "devrecruit-storyboard";
const DEFAULTS: StoryboardSettings = {
  theme: "both",
  surface: "page",
  group: "all",
};

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cached = DEFAULTS;

function read(): StoryboardSettings {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cached = { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
    } catch {
      cached = DEFAULTS;
    }
  }
  return cached;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function updateSettings(change: Partial<StoryboardSettings>) {
  localStorage.setItem(KEY, JSON.stringify({ ...read(), ...change }));
  for (const listener of listeners) listener();
}

export function useSettings(): StoryboardSettings {
  return useSyncExternalStore(subscribe, read, () => DEFAULTS);
}
