"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

type ParamPatch = Record<string, string | null | undefined>;

type SetOptions = {
  /** Keep ?page (default: a filter change goes back to the first page) */
  keepPage?: boolean;
  /** Add a history entry instead of replacing the current one */
  push?: boolean;
  /** false keeps the scroll position (e.g. switching a tab) */
  scroll?: boolean;
};

/**
 * Search params of the current page as list state: read a param, change some
 * and navigate. A param set to null, "" or its default is removed from the URL.
 *
 * ```tsx
 * const { get, setParams, isPending } = useUrlParams();
 * setParams({ status: value }, { defaults: { status: "open" } });
 * ```
 */
export function useUrlParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const get = (key: string, fallback = "") => searchParams.get(key) ?? fallback;

  /** The URL of this page with the patch applied */
  const hrefWith = (
    patch: ParamPatch,
    options: SetOptions & { defaults?: Record<string, string> } = {},
  ) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!options.keepPage) params.delete("page");
    for (const [key, value] of Object.entries(patch)) {
      if (!value || value === options.defaults?.[key]) params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    return (query ? `${pathname}?${query}` : pathname) as Route;
  };

  const setParams = (
    patch: ParamPatch,
    options: SetOptions & { defaults?: Record<string, string> } = {},
  ) => {
    const href = hrefWith(patch, options);
    const navigateOptions =
      options.scroll === undefined ? undefined : { scroll: options.scroll };
    startTransition(() => {
      if (options.push) router.push(href, navigateOptions);
      else router.replace(href, navigateOptions);
    });
  };

  /** The page without any param: the "Reset" target */
  const resetHref = pathname as Route;

  return { get, setParams, hrefWith, resetHref, searchParams, isPending };
}
