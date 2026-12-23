import { cn } from "cn";
import type { ReactNode } from "react";

const tones = {
  /** Waits for whoever reads the page */
  turn: { box: "bg-primary/10", lead: "text-primary-ink" },
  /** Nothing to do */
  done: { box: "bg-muted/60", lead: "text-success" },
  /** Waits for someone else */
  waiting: { box: "bg-muted/60", lead: "text-warning" },
  neutral: { box: "bg-muted/60", lead: "text-heading" },
};

/**
 * Where the page stands and what to do about it, in one line: the state first,
 * then the actions, with at most one primary button.
 */
export function StatusLine({
  tone = "neutral",
  lead,
  children,
  actions,
}: {
  tone?: keyof typeof tones;
  lead?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg px-4 py-3 text-sm",
        tones[tone].box,
      )}
    >
      <p className="flex-[1_1_16rem] min-w-0 wrap-anywhere">
        {lead && (
          <strong className={tones[tone].lead} aria-live="polite">
            {lead}
          </strong>
        )}
        {lead && children ? " · " : null}
        {children}
      </p>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
