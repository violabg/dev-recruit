import { cn } from "cn";

/**
 * Official Spindox wordmark, always black or white: the `logo` token picks the
 * one the surface asks for (light theme, dark theme, green rail). The PNG from
 * the brand kit is used as a mask, so one file serves every surface.
 * Brand guidelines: never narrower than 1.5 cm (57px) on screen.
 */
export function SpindoxLogo({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Spindox"
      className={cn(
        "inline-block bg-logo w-24 aspect-[568/111] shrink-0 mask-[url(/brand/spindox-logo.png)] mask-contain mask-no-repeat mask-center",
        className,
      )}
    />
  );
}

/** The Spindox "segno", in the current text colour. Decorative. */
export function SpindoxSegno({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 568 110"
      fill="currentColor"
      className={cn("w-15 h-auto shrink-0", className)}
    >
      <path d="M20.5 0H568L551 85 0 110Z" />
    </svg>
  );
}

/** Company logo followed by the product name: the mark of every page shell. */
export function BrandLockup({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-3 font-display font-semibold text-foreground text-base",
        className,
      )}
    >
      <SpindoxLogo />
      <span aria-hidden className="bg-border w-px h-5" />
      DevRecruit
    </span>
  );
}
