import { cn } from "cn";
import type { ReactNode } from "react";

const tones = {
  shared: "border-dashed border-muted-foreground/50 bg-muted/50",
  active: "border-primary/40 border-s-4 border-s-primary bg-card",
  exercise:
    "border-section-exercises/50 border-s-4 border-s-section-exercises bg-card",
  plain: "border-border bg-card",
};

export function WorkSection({
  title,
  children,
  tone = "plain",
  description,
}: {
  title: ReactNode;
  children: ReactNode;
  tone?: keyof typeof tones;
  description?: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-xl border p-4 text-sm leading-relaxed wrap-anywhere sm:p-5",
        tones[tone],
      )}
    >
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold tracking-tight text-heading">
          {title}
        </h2>
        {description && (
          <div className="text-muted-foreground">{description}</div>
        )}
      </div>
      {children}
    </section>
  );
}

export function ActionBar({
  children,
  hint,
}: {
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-border bg-band px-4 py-3 shadow-[0_-4px_16px_#0001]">
      {hint && (
        <div className="mr-auto min-w-0 flex-[1_1_16rem] text-sm text-muted-foreground">
          {hint}
        </div>
      )}
      {children}
    </div>
  );
}
