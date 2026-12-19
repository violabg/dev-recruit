import { cn } from "cn";
import type { ReactNode } from "react";

/** One component of the storyboard: its name, its file and its states. */
export function Story({
  title,
  file,
  note,
  children,
}: {
  title: string;
  /** File under `components/`, without extension */
  file: string;
  /** What to check here */
  note?: string;
  children: ReactNode;
}) {
  return (
    <article className="flex flex-col gap-4 border-t pt-5 pb-8 min-w-0">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-display font-bold text-heading text-lg">{title}</h3>
        <code className="text-muted-foreground text-xs">{file}</code>
        {note && (
          <p className="text-muted-foreground text-sm basis-full">{note}</p>
        )}
      </header>
      {children}
    </article>
  );
}

/** A labelled line of variants, side by side. */
export function Row({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <span className="text-muted-foreground text-xs">{label}</span>
      <div className={cn("flex flex-wrap items-center gap-3 min-w-0", className)}>
        {children}
      </div>
    </div>
  );
}

/** Columns for fields, so each state is read next to the others. */
export function Columns({ children }: { children: ReactNode }) {
  return (
    <div className="gap-x-6 gap-y-5 grid @2xl/page:grid-cols-2 @6xl/page:grid-cols-3 items-start">
      {children}
    </div>
  );
}
