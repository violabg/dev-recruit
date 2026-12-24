"use client";

import {
  AdminFormCard,
  useCorrection,
} from "@/components/admin/admin-form-card";
import {
  DateTimeField,
  InputField,
  NumberField,
  SelectField,
} from "@/components/ui/rhf-inputs";
import { adminUpdateSessionAction } from "@/lib/actions/admin/entities";
import { SESSION_STATUS_PRESENTATION } from "@/lib/presentation/session";
import {
  adminSessionFormSchema,
  type AdminSessionFormData,
} from "@/lib/schemas/admin";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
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
  const { correct, formProps, isPending } = useCorrection();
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
    correct(
      (reason) =>
        adminUpdateSessionAction(
          session.id,
          {
            ...values,
            meetingUrl: values.meetingUrl || null,
          },
          reason,
        ),
      "Sessione aggiornata",
    );
  });

  return (
    <AdminFormCard
      title="Dati della sessione"
      onSubmit={onSubmit}
      {...formProps}
    >
      <div className="grid grid-cols-1 gap-4 @3xl/page:grid-cols-[1fr_12rem]">
        <DateTimeField
          control={form.control}
          name="scheduledAt"
          required
          disabled={isPending}
        />
        <NumberField
          control={form.control}
          name="durationMinutes"
          label="Durata (minuti)"
          min={10}
          max={480}
          step={5}
          required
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
    </AdminFormCard>
  );
}
