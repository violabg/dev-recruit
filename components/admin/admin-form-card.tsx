"use client";

import { CorrectionReasonField } from "@/components/admin/correction-confirm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAction } from "@/hooks/use-action";
import type { ActionResult } from "@/lib/utils/action-result";
import { useState, type FormEventHandler, type ReactNode } from "react";

/**
 * The save of an admin correction: it goes to the history with its reason,
 * which is cleared once saved. `formProps` go to `AdminFormCard`.
 */
export function useCorrection() {
  const { run, isPending } = useAction();
  const [reason, setReason] = useState("");

  return {
    isPending,
    correct: (
      action: (reason: string) => Promise<ActionResult<object> | void>,
      success: string,
    ) => {
      void run(() => action(reason), {
        success,
        onSuccess: () => setReason(""),
      });
    },
    formProps: {
      isPending,
      correction: { value: reason, onChange: setReason },
    },
  };
}

/** The card of an admin form: title, fields, reason of the correction, save. */
export function AdminFormCard({
  title,
  onSubmit,
  isPending,
  correction,
  submitLabel = "Salva",
  actions,
  footer,
  children,
}: {
  title: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  isPending: boolean;
  /** The reason the history keeps: without it the save stays disabled */
  correction?: { value: string; onChange: (value: string) => void };
  submitLabel?: string;
  /** Next to the title */
  actions?: ReactNode;
  /** Under the form, outside of it */
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          {children}
          {correction && <CorrectionReasonField {...correction} />}
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={isPending}
              disabled={correction && !correction.value.trim()}
            >
              {submitLabel}
            </Button>
          </div>
        </form>
        {footer}
      </CardContent>
    </Card>
  );
}
