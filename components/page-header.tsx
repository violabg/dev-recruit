import type { Route } from "next";
import {
  SectionMark,
  SectionMarkPlaceholder,
} from "@/components/dashboard/section-mark";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { TitleTransition } from "@/components/title-transition";
import Link from "next/link";
import { Fragment, Suspense, type ReactNode } from "react";

/** One step of a page trail: a real name, with a link unless it is the page. */
export type Crumb = { label: string; href?: Route };

type PageHeaderProps = {
  title: string;
  /**
   * The href of this page, when a list links to it with `TableRowLink`: the
   * name in the row grows into the title.
   */
  titleTransitionName?: Route;
  description?: string;
  info?: ReactNode;
  actionBtns?: ReactNode;
  /**
   * Under the title row, inside the band: where the page stands in its flow
   * (a station track, the next action, a queue summary).
   */
  children?: ReactNode;
  /**
   * Trail of real names above the section eyebrow. Only inner pages pass it:
   * a section's main page is already marked by the sidebar.
   */
  breadcrumbs?: Crumb[];
};

/** Shared title styling (also used by PageHeaderSkeleton). */
export const PAGE_TITLE_CLASS =
  "font-title text-heading text-[1.75rem] @5xl/page:text-[2rem] text-balance leading-[2.25rem] @5xl/page:leading-[2.5rem] tracking-[-0.01em]";

/**
 * The white band at the top of a page: spans the content area (globals.css).
 */
export const PAGE_BAND_CLASS =
  "relative page-band flex flex-col gap-6 bg-band mb-8 pt-6 @3xl/page:pt-8 pb-6 border-b";

/**
 * Page header band: breadcrumbs (inner pages), section mark (segno, eyebrow
 * and bottom line in the section's hue), title, context and actions, then the optional flow
 * content. Actions: next step first, delete last.
 */
const PageHeader = ({
  title,
  titleTransitionName,
  description,
  actionBtns,
  info,
  children,
  breadcrumbs,
}: PageHeaderProps) => {
  return (
    <header className={PAGE_BAND_CLASS}>
      <div className="flex flex-wrap justify-between items-start gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-96">
          {breadcrumbs && breadcrumbs.length > 0 && (
            <Breadcrumb
              aria-label="Percorso"
              className="mb-2 text-sm text-muted-foreground"
            >
              <BreadcrumbList>
                {breadcrumbs.map((crumb, index) => {
                  const isLast = index === breadcrumbs.length - 1;
                  return (
                    <Fragment key={`${crumb.label}-${index}`}>
                      <BreadcrumbItem>
                        {isLast ? (
                          <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                        ) : crumb.href ? (
                          <BreadcrumbLink
                            render={<Link href={crumb.href} />}
                          >
                            {crumb.label}
                          </BreadcrumbLink>
                        ) : (
                          <span className="text-muted-foreground">
                            {crumb.label}
                          </span>
                        )}
                      </BreadcrumbItem>
                      {!isLast && <BreadcrumbSeparator />}
                    </Fragment>
                  );
                })}
              </BreadcrumbList>
            </Breadcrumb>
          )}
          <Suspense fallback={<SectionMarkPlaceholder />}>
            <SectionMark />
          </Suspense>
          <h1 className={PAGE_TITLE_CLASS}>
            {titleTransitionName ? (
              <TitleTransition href={titleTransitionName}>
                {title}
              </TitleTransition>
            ) : (
              title
            )}
          </h1>
          {description && (
            <p className="mt-1.5 max-w-prose text-muted-foreground text-base">
              {description}
            </p>
          )}
          {info && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-2.5 text-sm">
              {info}
            </div>
          )}
        </div>
        {actionBtns && (
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {actionBtns}
          </div>
        )}
      </div>
      {children}
    </header>
  );
};

export default PageHeader;
