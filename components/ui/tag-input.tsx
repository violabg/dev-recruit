"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createParts } from "@ui-sdk/react/primitive";
import { cn } from "cn";
import { X } from "lucide-react";
import * as React from "react";
import { tagInput } from "./tag-input-primitive";

const {
  Root: TagInputRoot,
  Tag: TagInputChip,
  TagRemove: TagInputChipRemove,
  Input: TagInputControl,
  Clear: TagInputClear,
} = createParts(tagInput, {
  root: "div",
  tag: "span",
  "tag-remove": "button",
  input: "input",
  clear: "button",
});

export type TagInputProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange"
> & {
  value: string[];
  onValueChange: (value: string[]) => void;
  placeholder?: string;
  maxTags?: number;
  allowDuplicates?: boolean;
  disabled?: boolean;
  showClear?: boolean;
};

export function TagInput({
  id,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  value,
  onValueChange,
  placeholder = "Aggiungi un tag…",
  maxTags,
  allowDuplicates = false,
  disabled = false,
  showClear = false,
  className,
  ...props
}: TagInputProps) {
  return (
    <TagInputRoot
      value={value}
      onValueChange={onValueChange}
      maxTags={maxTags}
      allowDuplicates={allowDuplicates}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      className={cn(
        "flex flex-wrap items-center gap-2 bg-transparent dark:bg-input/30 px-2.5 py-2 border border-input aria-invalid:border-destructive aria-invalid:focus-within:border-destructive focus-within:border-ring dark:aria-invalid:border-destructive/50 rounded-md aria-invalid:focus-within:ring-destructive/50 focus-within:ring-[3px] focus-within:ring-ring/50 w-full min-h-10 text-foreground data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {value.map((tag, index) => (
        <TagInputChip
          key={tag}
          value={tag}
          index={index}
          render={
            <Badge
              variant="secondary"
              className="group/badge relative ps-2 pe-1 border-none rounded-md h-7 font-medium text-secondary-foreground text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          }
        >
          <span className="max-w-56 truncate">{tag}</span>
          <TagInputChipRemove
            value={tag}
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground hover:text-foreground"
              />
            }
          >
            <X className="size-3.5" aria-hidden="true" />
          </TagInputChipRemove>
        </TagInputChip>
      ))}
      <TagInputControl
        id={id}
        aria-label={ariaLabel ? `${ariaLabel} (nuovo tag)` : placeholder}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        placeholder={placeholder}
        className="flex-1 bg-transparent shadow-none p-0 border-0 outline-none focus-visible:ring-0 w-[18ch] min-w-[18ch] h-7 text-sm placeholder:text-muted-foreground disabled:cursor-not-allowed"
      />
      {showClear && value.length > 0 && (
        <TagInputClear
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="ms-auto text-muted-foreground hover:text-foreground"
            />
          }
        >
          <X className="size-3.5" aria-hidden="true" />
        </TagInputClear>
      )}
    </TagInputRoot>
  );
}
