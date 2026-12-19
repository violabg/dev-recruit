import { BrandLockup, SpindoxSegno } from "@/components/brand/spindox";
import { PAGE_TITLE_CLASS } from "@/components/page-header";
import type { ReactNode } from "react";

/**
 * Header band of the public apply pages, drawn as a brand cover: racing green
 * in both themes (hence the `dark` scope), white logo, celeste segno and the
 * title type of the dashboard's PageHeader.
 */
export function PublicHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  /** Under the description: counts, badges, a back link */
  children?: ReactNode;
}) {
  return (
    <header className="dark @container/page bg-brand-green text-foreground">
      <div className="mx-auto px-4 sm:px-8 pt-6 md:pt-8 pb-8 w-full max-w-6xl">
        <BrandLockup />
        <SpindoxSegno className="mt-8 text-primary" />
        <h1 className={`${PAGE_TITLE_CLASS} mt-3`}>{title}</h1>
        {description && (
          <p className="mt-2 max-w-prose text-muted-foreground text-base">
            {description}
          </p>
        )}
        {children && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 text-sm">
            {children}
          </div>
        )}
      </div>
    </header>
  );
}

/** Body column of the public apply pages, aligned with the header. */
export function PublicBody({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto px-4 sm:px-8 py-8 w-full max-w-6xl">
      {children}
    </main>
  );
}
