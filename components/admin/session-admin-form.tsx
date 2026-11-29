"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SelectField } from "@/components/ui/rhf-inputs";
import { adminUpdateSessionAction } from "@/lib/actions/admin/entities";
import {
  SESSION_STATUS_PRESENTATION,
} from "@/components/sessions/session-presentation";
import {
  adminSessionFormSchema,
  type AdminSessionFormData,
} from "@/lib/schemas/admin";
import { errorMessage } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import {
  toDateTimeLocalValue,
  withLocalScheduledAt,
} from "@/components/sessions/session-when-fields";

const STATUS_OPTIONS = Object.keys(SESSION_STATUS_PRESENTATION).map(
  (value) => ({
    value,
    label:
      SESSION_STATUS_PRESENTATION[
        value as keyof typeof SESSION_STATUS_PRESENTATION
      ].label,
  }),
);

type FormInput = z.input<typeof adminSessionFormSchema>;

/** Admin edit of a session: date, duration, link and any status. */
export function SessionAdminForm({
  session,
}: {
  session: {
    id: string;
    scheduledAt: Date;
    durationMinutes: number;
    meetingUrl: string | null;
    status: AdminSessionFormData["status"];
  };
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<FormInput, unknown, AdminSessionFormData>({
    resolver: withLocalScheduledAt(zodResolver(adminSessionFormSchema)),
    values: {
      scheduledAt: toDateTimeLocalValue(session.scheduledAt),
      durationMinutes: session.durationMinutes,
      meetingUrl: session.meetingUrl,
      status: session.status,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await adminUpdateSessionAction(session.id, {
        ...values,
        meetingUrl: values.meetingUrl || null,
      });
      if (!result.success) {
        toast.error(errorMessage(result.error));
        return;
      }
      toast.success("Sessione aggiornata");
    });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dati della sessione</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <InputField
              control={form.control}
              name="scheduledAt"
              label="Data e ora"
              type="datetime-local"
              required
            />
            <InputField
              control={form.control}
              name="durationMinutes"
              label="Durata (minuti)"
              type="number"
              min={10}
              max={480}
              required
              onChange={(event) =>
                form.setValue(
                  "durationMinutes",
                  event.target.valueAsNumber,
                  { shouldDirty: true, shouldValidate: true },
                )
              }
            />
          </div>
          <InputField
            control={form.control}
            name="meetingUrl"
            label="Link della riunione"
          />
          <SelectField
            control={form.control}
            name="status"
            label="Stato"
            options={STATUS_OPTIONS}
            required
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
