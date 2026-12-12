"use client";

import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  toast,
  type ToastRegionProps,
} from "@ui-sdk/react/toast";
import { cn } from "cn";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
  XCircle,
} from "lucide-react";

function ToastIcon({ type }: { type: string }) {
  switch (type) {
    case "success":
      return (
        <CheckCircle2
          className="size-4 shrink-0 text-success"
          aria-hidden="true"
        />
      );
    case "error":
      return (
        <XCircle
          className="size-4 shrink-0 text-destructive"
          aria-hidden="true"
        />
      );
    case "warning":
      return (
        <AlertTriangle
          className="size-4 shrink-0 text-warning"
          aria-hidden="true"
        />
      );
    case "info":
      return (
        <Info className="size-4 shrink-0 text-primary" aria-hidden="true" />
      );
    case "loading":
      return (
        <Loader2
          className="size-4 shrink-0 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
      );
    default:
      return null;
  }
}

export function AppToaster({
  side = "bottom",
  align = "center",
  className,
  ...props
}: Omit<ToastRegionProps, "children">) {
  return (
    <ToastRegion
      side={side}
      align={align}
      aria-label="Notifiche"
      className={cn(
        "fixed z-50 flex flex-col gap-2 p-4 pointer-events-none outline-none",
        "data-[side=bottom]:bottom-0 data-[side=top]:top-0",
        "data-[align=center]:left-1/2 data-[align=center]:-translate-x-1/2",
        "data-[align=start]:left-0 data-[align=end]:right-0",
        "w-full max-w-sm",
        className,
      )}
      {...props}
    >
      {(item) => (
        <Toast
          className={cn(
            "pointer-events-auto relative flex items-start gap-2.5 w-full rounded-xl border bg-popover p-3.5 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10",
            "transition-[opacity,transform] duration-200 ease-out",
            "data-starting-style:translate-y-2 data-starting-style:opacity-0",
            "data-ending-style:translate-y-2 data-ending-style:opacity-0",
            "data-[type=success]:border-success/35 data-[type=success]:bg-popover",
            "data-[type=error]:border-destructive/40 data-[type=error]:bg-popover",
            "data-[type=warning]:border-warning/40 data-[type=warning]:bg-popover",
            "data-[type=info]:border-primary/35 data-[type=info]:bg-popover",
            "motion-reduce:transition-none",
          )}
          style={{
            transform:
              "translate(calc(var(--toast-swipe-x, 0) * 1px), calc(var(--toast-swipe-y, 0) * 1px))",
          }}
        >
          <div className="mt-0.5">
            <ToastIcon type={item.type} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <ToastTitle className="font-medium leading-snug text-foreground" />
            <ToastDescription className="text-xs leading-snug text-muted-foreground empty:hidden" />
          </div>
          {item.action && (
            <ToastAction className="inline-flex h-7 shrink-0 items-center rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          )}
          <ToastClose
            aria-label="Chiudi notifica"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" aria-hidden="true" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  );
}

export { toast };
