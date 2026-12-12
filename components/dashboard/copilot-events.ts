"use client";

const listeners = new Set<() => void>();

export function toggleCopilotSheet(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeCopilotToggle(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
