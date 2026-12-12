"use client";

import * as AccordionPrimitive from "@ui-sdk/react/accordion";
import { cn } from "cn";
import * as React from "react";

function Accordion({
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Accordion>) {
  return (
    <AccordionPrimitive.Accordion
      className={cn("flex flex-col", className)}
      {...props}
    />
  );
}

function AccordionItem({
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.AccordionItem>) {
  return (
    <AccordionPrimitive.AccordionItem className={cn(className)} {...props} />
  );
}

function AccordionHeader({
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.AccordionHeader>) {
  return (
    <AccordionPrimitive.AccordionHeader className={cn(className)} {...props} />
  );
}

function AccordionTrigger({
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.AccordionTrigger>) {
  return (
    <AccordionPrimitive.AccordionTrigger className={cn(className)} {...props} />
  );
}

function AccordionPanel({
  className,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.AccordionPanel>) {
  return (
    <AccordionPrimitive.AccordionPanel className={cn(className)} {...props} />
  );
}

export {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
};
