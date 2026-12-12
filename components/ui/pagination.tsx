"use client"

import * as React from "react"
import * as PaginationPrimitive from "@ui-sdk/react/pagination"
import { cn } from "cn"

import { buttonVariants } from "@/components/ui/button"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MoreHorizontalIcon,
} from "lucide-react"

function Pagination({
  className,
  "aria-label": ariaLabel = "Paginazione",
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.Pagination>) {
  return (
    <PaginationPrimitive.Pagination
      aria-label={ariaLabel}
      className={cn("mx-auto flex w-full justify-center", className)}
      {...props}
    />
  )
}

function PaginationList({
  className,
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.PaginationList>) {
  return (
    <PaginationPrimitive.PaginationList
      className={cn("flex items-center gap-0.5", className)}
      {...props}
    />
  )
}

function PaginationItem({
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.PaginationItem>) {
  return <PaginationPrimitive.PaginationItem {...props} />
}

function PaginationLink({
  className,
  size = "icon",
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.PaginationLink> & {
  size?: "default" | "sm" | "lg" | "icon"
}) {
  return (
    <PaginationPrimitive.PaginationLink
      className={cn(
        buttonVariants({ variant: "ghost", size }),
        "data-current:border data-current:border-input data-current:bg-background data-current:hover:bg-accent data-current:hover:text-accent-foreground",
        className
      )}
      {...props}
    />
  )
}

function PaginationPrevious({
  className,
  text = "Precedente",
  ...props
}: Omit<
  React.ComponentProps<typeof PaginationPrimitive.PaginationPrevious>,
  "children"
> & { text?: string }) {
  return (
    <PaginationPrimitive.PaginationPrevious
      aria-label="Vai alla pagina precedente"
      className={cn(
        buttonVariants({ variant: "ghost", size: "default" }),
        "pl-1.5! data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <ChevronLeftIcon data-icon="inline-start" aria-hidden="true" />
      <span className="hidden sm:block">{text}</span>
    </PaginationPrimitive.PaginationPrevious>
  )
}

function PaginationNext({
  className,
  text = "Successiva",
  ...props
}: Omit<
  React.ComponentProps<typeof PaginationPrimitive.PaginationNext>,
  "children"
> & { text?: string }) {
  return (
    <PaginationPrimitive.PaginationNext
      aria-label="Vai alla pagina successiva"
      className={cn(
        buttonVariants({ variant: "ghost", size: "default" }),
        "pr-1.5! data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span className="hidden sm:block">{text}</span>
      <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
    </PaginationPrimitive.PaginationNext>
  )
}

function PaginationEllipsis({
  className,
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.PaginationEllipsis>) {
  return (
    <PaginationPrimitive.PaginationEllipsis
      className={cn(
        "flex size-8 items-center justify-center [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <MoreHorizontalIcon aria-hidden="true" />
      <span className="sr-only">Altre pagine</span>
    </PaginationPrimitive.PaginationEllipsis>
  )
}

export {
  Pagination,
  PaginationList,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
}
