import type { Route } from "next";
import { ViewTransition, type ReactNode } from "react";

/** Set by the links that open a detail page from its row in a list. */
export const OPEN_DETAIL_TRANSITION = "open-detail";

const SHARE = { [OPEN_DETAIL_TRANSITION]: "title-morph", default: "none" };

/**
 * The name of an item, on its list row and as the title of its page: opening
 * the item moves the name from one to the other. `href` pairs the two.
 *
 * It animates only in a navigation that carries `OPEN_DETAIL_TRANSITION`.
 * Every other update (filters, refresh, Suspense, streaming) leaves it still,
 * so the page never cross-fades as a whole.
 */
export function TitleTransition({
  href,
  children,
}: {
  href: Route;
  children: ReactNode;
}) {
  return (
    <ViewTransition
      name={`title${href.replace(/[^a-zA-Z0-9]/g, "-")}`}
      share={SHARE}
      default="none"
    >
      <span className="inline-block">{children}</span>
    </ViewTransition>
  );
}
