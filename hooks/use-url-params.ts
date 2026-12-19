"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";

type ParamPatch = Record<string, string | null | undefined>;

type SetOptions = {
  /** Keep ?page (default: a filter change goes back to the first page) */
  keepPage?: boolean;
  /** Add a history entry instead of replacing the current one */
  push?: boolean;
  /** false keeps the scroll position (e.g. switching a tab) */
  scroll?: boolean;
  /**
   * Change the URL without asking the server for the page again: for a param
   * read only in the browser (a tab or a view already on the page)
   */
  shallow?: boolean;
};

type PatchOptions = SetOptions & { defaults?: Record<string, string> };

/**
 * The change still on its way to the URL, shared by the controls of the page:
 * a second filter touched before the first one arrives adds to it instead of
 * replacing it.
 */
let inFlight: { owner: symbol; pathname: string; query: string } | null = null;

/**
 * Search params of the current page as list state: read a param, change some
 * and navigate. A param set to null, "" or its default is removed from the URL.
 * `get` returns the new value at once, while the page for it is loading, so a
 * control needs no state of its own and stays enabled.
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
  const [query, setQuery] = useOptimistic(searchParams.toString());
  const [owner] = useState(() => Symbol("url-params"));

  useEffect(() => {
    if (!isPending) return;
    return () => {
      if (inFlight?.owner === owner) inFlight = null;
    };
  }, [isPending, owner]);

  const get = (key: string, fallback = "") =>
    new URLSearchParams(query).get(key) ?? fallback;

  const queryWith = (base: string, patch: ParamPatch, options: PatchOptions) => {
    const params = new URLSearchParams(base);
    if (!options.keepPage) params.delete("page");
    for (const [key, value] of Object.entries(patch)) {
      if (!value || value === options.defaults?.[key]) params.delete(key);
      else params.set(key, value);
    }
    return params.toString();
  };

  const hrefOf = (nextQuery: string) =>
    (nextQuery ? `${pathname}?${nextQuery}` : pathname) as Route;

  /** The URL of this page with the patch applied */
  const hrefWith = (patch: ParamPatch, options: PatchOptions = {}) =>
    hrefOf(queryWith(query, patch, options));

  const setParams = (patch: ParamPatch, options: PatchOptions = {}) => {
    const base = inFlight?.pathname === pathname ? inFlight.query : query;
    const nextQuery = queryWith(base, patch, options);
    const href = hrefOf(nextQuery);

    if (options.shallow) {
      window.history.replaceState(null, "", href);
      return;
    }

    inFlight = { owner, pathname, query: nextQuery };
    const navigateOptions =
      options.scroll === undefined ? undefined : { scroll: options.scroll };
    startTransition(() => {
      setQuery(nextQuery);
      if (options.push) router.push(href, navigateOptions);
      else router.replace(href, navigateOptions);
    });
  };

  /** The page without any param: the "Reset" target */
  const resetHref = pathname as Route;

  return { get, setParams, hrefWith, resetHref, searchParams, isPending };
}
