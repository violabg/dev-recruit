/**
 * Project-specific visual overrides for stock shadcn/ui (ui-sdk-nova) components.
 *
 * Kept separate from `components/ui/*.tsx` so upstream updates via
 * `pnpm dlx shadcn@latest add <component> --diff <file>` stay minimal and easy
 * to merge without losing local design customizations.
 */

export const buttonCustomVariants = {
  default:
    "bg-primary text-primary-foreground transition-colors hover:bg-primary/85",
  outline:
    "border-input bg-card hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
  success: "bg-success text-primary-foreground shadow-sm hover:bg-success/90",
  ghostDestructive:
    "text-destructive shadow-sm hover:bg-destructive hover:text-primary-foreground",
} as const;

/**
 * Dialog: the content scrolls, the header and the close button stay in view.
 * Flex, not grid: a sticky grid item cannot leave its own row. No top padding:
 * browsers stick the header below it, and the content would show in the gap.
 */
export const dialogContentCustomClass =
  "flex max-h-[calc(100dvh-2rem)] flex-col overflow-y-auto pt-0";
export const dialogHeaderCustomClass =
  "sticky top-0 z-10 -mx-4 shrink-0 border-b bg-popover py-5 pr-14 pl-4";
/** Zero height: the button lies over the header without taking a row. */
export const dialogCloseSlotClass =
  "sticky top-3.5 z-20 order-first mt-3.5 -mb-7.5 h-0 shrink-0 self-end";

/** Every form field sits on the `field` colour: see the token in app/theme.css. */
export const inputCustomClass =
  "h-9 bg-field transition-[color,box-shadow] file:h-7 dark:bg-field";

export const textareaCustomClass =
  "min-w-0 bg-field px-3 transition-all hover:border-ring/30 focus-within:border-ring/30 focus-visible:border-ring/50 focus-visible:ring-4 focus-visible:ring-ring/20 aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-3 aria-invalid:focus-visible:ring-destructive/20 dark:bg-field";

export const selectTriggerCustomClass =
  "bg-field px-3 transition-all hover:border-ring/40 hover:bg-field-hover focus-within:border-ring/30 focus-visible:border-ring/50 focus-visible:ring-4 focus-visible:ring-ring/20 data-[size=default]:h-9 *:data-[slot=select-value]:min-w-0 dark:bg-field dark:hover:bg-field-hover";

/**
 * Pill switches (default tabs, segmented control): on light, a white pill with
 * a border on a grey track, or the selected one does not stand out.
 */
export const switchTrackCustomClass = "bg-input/50 dark:bg-muted";
export const switchPillCustomClass = "border border-input bg-card shadow-sm";
export const tabsTriggerPillCustomClass =
  "group-data-[variant=default]/tabs-list:data-[selected]:border-input not-dark:group-data-[variant=default]/tabs-list:data-[selected]:bg-card";

export const tabsListLineCustomClass =
  "w-full justify-start gap-5 border-b px-0 group-data-horizontal/tabs:h-10";

export const tabsTriggerLineCustomClass =
  "group-data-[variant=line]/tabs-list:flex-none group-data-[variant=line]/tabs-list:px-0.5 group-data-[variant=line]/tabs-list:text-[0.9375rem] group-data-[variant=line]/tabs-list:data-[selected]:font-semibold group-data-[variant=line]/tabs-list:data-[selected]:text-heading after:rounded-full after:bg-primary group-data-horizontal/tabs:after:bottom-[-4px]";

export const inputGroupCustomClass = "h-9 bg-field dark:bg-field";

/** Checkbox and radio, unchecked: checked keeps the primary fill. */
export const choiceControlCustomClass =
  "not-data-checked:bg-field dark:not-data-checked:bg-field";

export const comboboxChipsCustomClass =
  "min-h-10 gap-2 bg-field py-2 transition-[color,box-shadow] has-data-[slot=combobox-chip]:px-1.5 dark:bg-field";

export const comboboxChipCustomClass =
  "h-7 rounded-md bg-secondary ps-2 pe-1 text-secondary-foreground transition-colors";
