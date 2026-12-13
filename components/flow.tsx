import type { Route } from "next";
import { cn } from "cn";
import { Check } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * The flow language of the dashboard: every sequence the user moves through
 * (application stages, session steps, the home queues) is drawn as
 * stations on a line. Passed stations are brand green, the current one is
 * brand blue with a halo, the rest sit on the grey rail. Server-safe.
 */

export type StationState = "done" | "current" | "todo";

export type Station = {
  key: string;
  label: string;
  state: StationState;
  /** Short line under the label (e.g. "da 2 giorni") */
  hint?: ReactNode;
  /** Makes the station a link */
  href?: Route;
};

/** Node of a station: filled when passed, ringed when current, hollow ahead. */
function StationNode({
  state,
  size = "md",
}: {
  state: StationState;
  size?: "sm" | "md";
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative z-10 flex justify-center items-center rounded-full shrink-0",
        size === "md" ? "border-4 size-[22px]" : "border-[3px] size-3.5",
        state === "done" && "bg-track-done border-track-done text-secondary-foreground",
        state === "current" && "bg-band border-primary ring-4 ring-primary/20",
        state === "todo" && "bg-band border-track-rail",
      )}
    >
      {state === "done" && size === "md" && (
        <Check className="size-2.5" strokeWidth={4} />
      )}
    </span>
  );
}

/** Spoken state of a station, for screen readers. */
const STATE_TEXT: Record<StationState, string> = {
  done: "fatto",
  current: "fase attuale",
  todo: "da fare",
};

/**
 * Horizontal track of stations. The connector after a station is coloured
 * when the next station has been reached; connectors grow in once on load
 * (the only ambient motion, off with reduced motion). Below `sm` only the
 * current station keeps its label.
 */
export function StationTrack({
  stations,
  label,
  className,
}: {
  stations: Station[];
  /** aria-label of the list */
  label: string;
  className?: string;
}) {
  return (
    <ol
      aria-label={label}
      className={cn("@container grid", className)}
      style={{ gridTemplateColumns: `repeat(${stations.length}, minmax(0, 1fr))` }}
    >
      {stations.map((station, index) => {
        const next = stations[index + 1];
        const content = (
          <>
            <StationNode state={station.state} />
            <span
              className={cn(
                "flex flex-col items-center mt-2 px-1 max-w-full text-xs @md:text-sm text-center leading-tight",
                station.state === "current"
                  ? "font-semibold text-primary-ink"
                  : station.state === "done"
                    ? "text-foreground"
                    : "text-muted-foreground",
                station.state !== "current" && "@max-md:sr-only",
              )}
            >
              <span className="max-w-full truncate">{station.label}</span>
              {station.hint && (
                <span className="mt-0.5 font-normal text-muted-foreground text-xs">
                  {station.hint}
                </span>
              )}
              <span className="sr-only">, {STATE_TEXT[station.state]}</span>
            </span>
          </>
        );

        return (
          <li
            key={station.key}
            aria-current={station.state === "current" ? "step" : undefined}
            className="relative flex flex-col items-center min-w-0"
          >
            {next && (
              <span
                aria-hidden
                className="top-[9px] left-1/2 absolute bg-track-rail rounded-full w-full h-1 overflow-hidden"
              >
                {next.state !== "todo" && (
                  <span
                    className={cn(
                      "block size-full origin-left motion-safe:animate-[pipeline-grow_450ms_cubic-bezier(0.2,0.7,0.2,1)_both]",
                      next.state === "current" ? "bg-primary" : "bg-track-done",
                    )}
                    style={{ animationDelay: `${index * 60}ms` }}
                  />
                )}
              </span>
            )}
            {station.href ? (
              <Link
                href={station.href}
                className="group flex flex-col items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-w-full [&>span:last-child]:hover:underline"
              >
                {content}
              </Link>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ol>
  );
}

export type StopTone = "active" | "clear" | "warn";

/** Vertical line holding stops; `children` are <StationStop>s or dividers. */
export function StationLine({ children }: { children: ReactNode }) {
  return (
    <ol className="relative flex flex-col gap-5 before:top-3 before:bottom-3 before:left-[9px] before:absolute before:bg-track-rail before:rounded-full before:w-1">
      {children}
    </ol>
  );
}

/**
 * One stop on a StationLine: ringed blue when it holds work, filled green
 * when clear, ringed amber for a warning. A clear stop shows only its title
 * and `clearText`.
 */
export function StationStop({
  id,
  title,
  count,
  tone,
  clearText,
  hint,
  help,
  children,
}: {
  id?: string;
  title: string;
  count: number;
  tone: StopTone;
  /** Shown instead of the count when the stop is clear */
  clearText?: string;
  /** Optional clarifying line under the heading */
  hint?: ReactNode;
  /** Optional contextual help icon next to the title */
  help?: ReactNode;
  children?: ReactNode;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <li
      id={id}
      aria-labelledby={headingId}
      className="relative pl-11 scroll-mt-16"
    >
      <span
        aria-hidden
        className={cn(
          "top-0.5 left-0 absolute border-4 rounded-full size-[22px]",
          tone === "active" && "bg-background border-primary",
          tone === "clear" && "bg-track-done border-track-done",
          tone === "warn" && "bg-background border-track-warn",
        )}
      />
      <h2
        id={headingId}
        className={cn(
          "flex flex-wrap items-center gap-x-2 font-display leading-7",
          tone === "clear"
            ? "font-semibold text-muted-foreground text-base"
            : cn(
                "font-bold text-heading text-xl tracking-tight",
                !hint && "mb-2",
              ),
        )}
      >
        <span>{title}</span>
        {help}
        {tone === "clear" ? (
          <span className="font-sans font-medium text-success text-sm">
            <Check className="inline mr-1 size-3.5" aria-hidden />
            {clearText ?? "Niente da fare"}
          </span>
        ) : (
          <span
            className={cn(
              "rounded-full px-2.5 text-sm tabular-nums",
              tone === "warn" ? "bg-warning/10 text-warning" : "bg-primary/10 text-primary-ink",
            )}
          >
            {count}
          </span>
        )}
      </h2>
      {hint && (
        <p
          className={cn(
            "text-muted-foreground text-sm",
            tone !== "clear" && "mb-2",
          )}
        >
          {hint}
        </p>
      )}
      {tone !== "clear" && children}
    </li>
  );
}

export type QueueSummaryItem = {
  key: string;
  label: string;
  count: number;
  href: Route;
  /** Warning queues sit apart, after the flow */
  tone?: "flow" | "warn";
};

/**
 * Counts of the work queues in flow order, each a link to its stop. A bar
 * on top: blue with work, faint green when clear, amber for warnings.
 */
export function QueueSummary({ items }: { items: QueueSummaryItem[] }) {
  return (
    <ul
      className={cn(
        "gap-x-3 gap-y-4 grid grid-cols-2 @2xl/page:grid-cols-3",
        items.length > 5 ? "@5xl/page:grid-cols-6" : "@5xl/page:grid-cols-5",
      )}
    >
      {items.map((item) => {
        const clear = item.count === 0;
        const warn = item.tone === "warn";
        return (
          <li key={item.key}>
            <a
              href={item.href}
              className="group flex flex-col gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className={cn(
                  "rounded-full h-1",
                  clear
                    ? "bg-track-done/60"
                    : warn
                      ? "bg-track-warn"
                      : "bg-primary",
                )}
              />
              <span className="flex items-baseline gap-2 text-muted-foreground group-hover:text-foreground text-sm transition-colors">
                <span
                  className={cn(
                    "font-display font-extrabold text-xl tabular-nums",
                    clear
                      ? "text-muted-foreground/70"
                      : warn
                        ? "text-warning"
                        : "text-heading",
                  )}
                >
                  {item.count}
                </span>
                {item.label}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Row of a stop's list: the whole row is the link, `verb` looks like a button. */
export function QueueRow({
  applicationId,
  href,
  title,
  context,
  detail,
  verb,
  primary = false,
}: {
  applicationId?: string;
  href: Route;
  title: string;
  /** Secondary line under the title (e.g. the position) */
  context?: ReactNode;
  detail?: ReactNode;
  verb: string;
  /** The page's single next step: a filled primary, never a hover fill */
  primary?: boolean;
}) {
  return (
    <li>
      <Link
        data-slot="queue-row"
        data-application-id={applicationId}
        href={href}
        className="group items-center gap-x-4 gap-y-1 grid grid-cols-[minmax(0,1fr)_auto] @3xl/page:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] hover:bg-muted/60 focus-visible:bg-muted/60 px-4 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset transition-colors"
      >
        <span className="flex flex-col min-w-0">
          <span className="font-semibold text-heading wrap-anywhere">{title}</span>
          {context && (
            <span className="text-muted-foreground text-sm wrap-anywhere">
              {context}
            </span>
          )}
        </span>
        <span className="@max-3xl/page:order-last @max-3xl/page:col-span-2 min-w-0 text-muted-foreground text-sm wrap-anywhere">
          {detail}
        </span>
        <span
          className={cn(
            "inline-flex items-center px-3 border rounded-lg min-h-9 font-semibold text-sm transition-colors",
            primary
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-background text-foreground",
          )}
        >
          {verb}
        </span>
      </Link>
    </li>
  );
}

/** Card holding the rows of a stop. */
export function QueueList({ children }: { children: ReactNode }) {
  return (
    <ul className="bg-card rounded-xl ring-1 ring-border overflow-hidden divide-y">
      {children}
    </ul>
  );
}
