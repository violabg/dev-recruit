/**
 * Project-specific visual overrides for stock shadcn/ui (ui-sdk-nova) components.
 *
 * Kept separate from `components/ui/*.tsx` so upstream updates via
 * `pnpm dlx shadcn@latest add <component> --diff <file>` stay minimal and easy
 * to merge without losing local design customizations.
 */

export const buttonCustomVariants = {
  default:
    "bg-primary text-primary-foreground shadow-sm transition-all duration-300 hover:bg-primary/80 hover:shadow-[0_0_20px_-5px_var(--primary)]",
  outline:
    "border-input bg-card hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
  success: "bg-success text-primary-foreground shadow-sm hover:bg-success/90",
  ghostDestructive:
    "text-destructive shadow-sm hover:bg-destructive hover:text-primary-foreground",
} as const;

export const inputCustomClass =
  "h-9 rounded-md bg-card shadow-xs transition-[color,box-shadow] file:h-7 dark:bg-input/30";

export const textareaCustomClass =
  "min-w-0 bg-card px-3 shadow-xs transition-all hover:border-ring/30 hover:bg-muted/40 focus-within:border-ring/30 focus-visible:border-ring/50 focus-visible:ring-4 focus-visible:ring-ring/20 aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-3 aria-invalid:focus-visible:ring-destructive/20 dark:bg-input/30";

export const selectTriggerCustomClass =
  "bg-card px-3 shadow-sm transition-all hover:border-ring/40 hover:bg-muted/60 focus-within:border-ring/30 focus-visible:border-ring/50 focus-visible:ring-4 focus-visible:ring-ring/20 data-[size=default]:h-9 *:data-[slot=select-value]:min-w-0 dark:bg-input/30";

export const tabsListLineCustomClass =
  "w-full justify-start gap-5 border-b px-0 group-data-horizontal/tabs:h-10";

export const tabsTriggerLineCustomClass =
  "group-data-[variant=line]/tabs-list:flex-none group-data-[variant=line]/tabs-list:px-0.5 group-data-[variant=line]/tabs-list:text-[0.9375rem] group-data-[variant=line]/tabs-list:data-[selected]:font-semibold group-data-[variant=line]/tabs-list:data-[selected]:text-heading after:rounded-full after:bg-primary group-data-horizontal/tabs:after:bottom-[-4px]";

export const comboboxChipsCustomClass =
  "min-h-10 gap-2 rounded-md py-2 shadow-xs transition-[color,box-shadow] has-data-[slot=combobox-chip]:px-1.5";

export const comboboxChipCustomClass =
  "h-7 rounded-md bg-secondary ps-2 pe-1 text-secondary-foreground transition-colors";
