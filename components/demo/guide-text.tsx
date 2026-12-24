"use client";

import { cn } from "cn";
import { createContext, useContext } from "react";

export type HighlightApi = {
  /** Temporarily preview a label on hover/focus without losing the active highlight. */
  preview: (label: string) => void;
  /** Restore the active pinned/progressive highlight after hover/focus ends. */
  restore: () => void;
  /** Pin a specific label persistently until interacted or changed. */
  pin: (label: string, stepIndex?: number) => void;
  /** Labels the app window reported as currently absent from the open page. */
  missing: ReadonlySet<string>;
};

export const HighlightContext = createContext<HighlightApi | null>(null);

/** A «UI label»: bold, and with the app connected, hovering or clicking it
 * illuminates the matching control in the app window. */
function UiLabel({ token }: { token: string }) {
  const api = useContext(HighlightContext);
  const [label] = token.split("|");
  if (!api) {
    return <strong className="font-semibold text-foreground">{label}</strong>;
  }
  const missing = api.missing.has(token);
  return (
    <button
      type="button"
      title={
        missing
          ? "Elemento non ancora visibile nell’app (si illumina appena compare)."
          : "Clicca o passa il mouse per evidenziare nell’app"
      }
      className={cn(
        "inline cursor-pointer rounded-sm px-0.5 font-semibold text-foreground underline decoration-dotted decoration-warning underline-offset-4 outline-none hover:bg-warning/15 focus-visible:bg-warning/15",
        missing && "decoration-muted-foreground/70",
      )}
      onClick={(e) => {
        e.stopPropagation();
        api.pin(token);
      }}
      onMouseEnter={() => api.preview(token)}
      onMouseLeave={() => api.restore()}
      onFocus={() => api.preview(token)}
      onBlur={() => api.restore()}
    >
      {label}
    </button>
  );
}

/** Renders the «UI labels» of a guide sentence as interactive triggers. */
export function GuideText({ text }: { text: string }) {
  return text
    .split(/(«[^»]+»)/)
    .map((part, i) =>
      part.startsWith("«") ? (
        <UiLabel key={i} token={part.slice(1, -1)} />
      ) : (
        part
      ),
    );
}
