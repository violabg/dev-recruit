"use client";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupClear,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUrlParams } from "@/hooks/use-url-params";
import { Loader2, Search, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useDebouncedCallback } from "use-debounce";

/**
 * List filters bound to the URL: the server page reads the params and runs a
 * cached read. Every change goes back to the first page.
 */

export type FilterOption = { value: string; label: string };

const SEARCH_DEBOUNCE_MS = 800;

/** Search box bound to one URL param (`search` by default), debounced. */
export function UrlSearchInput({
  param = "search",
  placeholder,
  className = "relative flex-1",
}: {
  param?: string;
  placeholder: string;
  className?: string;
}) {
  const { searchParams, setParams, isPending } = useUrlParams();
  const urlValue = searchParams.get(param) ?? "";
  // The typed text runs ahead of the URL. The box follows the URL only when
  // the change comes from elsewhere (Reset, Back), not from its own search
  const [inputValue, setInputValue] = useState(urlValue);
  const [lastUrlValue, setLastUrlValue] = useState(urlValue);
  const [searched, setSearched] = useState<string | null>(null);
  if (urlValue !== lastUrlValue) {
    setLastUrlValue(urlValue);
    if (urlValue !== searched) {
      setSearched(null);
      setInputValue(urlValue);
    }
  }

  const search = useDebouncedCallback((term: string) => {
    setSearched(term);
    setParams({ [param]: term });
  }, SEARCH_DEBOUNCE_MS);

  const Icon = isPending ? Loader2 : Search;

  return (
    <InputGroup className={className}>
      <InputGroupAddon align="inline-start">
        <Icon
          className={`size-4 text-muted-foreground${
            isPending ? " animate-spin" : ""
          }`}
          aria-hidden="true"
        />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        name={param}
        placeholder={placeholder}
        aria-label={placeholder}
        value={inputValue}
        onValueChange={(nextValue) => {
          setInputValue(nextValue);
          search(nextValue);
        }}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupClear aria-label={`Cancella ${placeholder.toLowerCase()}`} />
      </InputGroupAddon>
    </InputGroup>
  );
}

/**
 * Select bound to one URL param. The default value needs no param: choosing
 * it removes the param. A value not among the options shows the default,
 * unless `children` adds options the client does not know.
 */
export function UrlSelectFilter({
  param,
  options,
  defaultValue,
  icon: Icon,
  ariaLabel,
  children,
}: {
  param: string;
  options: FilterOption[];
  defaultValue: string;
  icon: LucideIcon;
  ariaLabel?: string;
  /** Extra items rendered after the options (e.g. streamed from the server) */
  children?: ReactNode;
}) {
  const { get, setParams, isPending } = useUrlParams();
  const raw = get(param);
  const value =
    raw && (children || options.some((option) => option.value === raw))
      ? raw
      : defaultValue;

  return (
    <Select
      name={param}
      items={options}
      value={value}
      onValueChange={(next: string | null) =>
        setParams({ [param]: next }, { defaults: { [param]: defaultValue } })
      }
    >
      <SelectTrigger aria-label={ariaLabel}>
        {isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Icon className="size-4" />
        )}
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
        {children}
      </SelectContent>
    </Select>
  );
}

/** "Reset": the list page without any param. Shown only when `active`. */
export function UrlResetButton({ active }: { active: boolean }) {
  const { resetHref } = useUrlParams();
  if (!active) return null;

  return (
    <Button
      variant="ghostDestructive"
      size="lg"
      render={<Link href={resetHref} />}
    >
      <X className="mr-1 size-4" />
      Reset
    </Button>
  );
}

/** A search box and its Reset, the whole filter bar of a simple list. */
export function UrlSearchBar({
  param = "search",
  placeholder,
}: {
  param?: string;
  placeholder: string;
}) {
  const { get } = useUrlParams();

  return (
    <div className="flex flex-1 gap-2">
      <UrlSearchInput param={param} placeholder={placeholder} />
      <UrlResetButton active={Boolean(get(param))} />
    </div>
  );
}
