"use client";

import { Button } from "@/components/ui/button";
import { scheduleSessionAction } from "@/lib/actions/sessions";
import type { SchedulingData } from "@/lib/data/sessions";
import {
  scheduleSessionSchema,
  type ScheduleSessionInput,
} from "@/lib/schemas";
import { errorMessage } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus, Loader2 } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { SessionWhenFields, withLocalScheduledAt } from "./session-when-fields";

/** Schedules a session of the application phase. No email is sent. */
export function ScheduleSessionForm({ data }: { data: SchedulingData }) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<ScheduleSessionInput>({
    resolver: withLocalScheduledAt(zodResolver(scheduleSessionSchema)),
    values: {
      applicationPhaseId: data.applicationPhaseId,
      scheduledAt: "",
      durationMinutes: 60,
      meetingUrl: "",
      interviewerIds: data.defaultInterviewerIds,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      const result = await scheduleSessionAction(values);
      if (result && !result.success) {
        toast.error(errorMessage(new Error(result.error)));
      }
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-6" noValidate>
      {!data.isPrepared && (
        <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">
          La fase non è ancora preparata.{" "}
          <Link
            href={`/dashboard/positions/${data.positionId}/phases/${data.positionPhaseId}` as never}
            className="font-medium underline"
          >
            Prepara la fase
          </Link>
        </p>
      )}

      <SessionWhenFields
        control={form.control}
        setValue={form.setValue}
        errors={form.formState.errors}
        users={data.interviewerOptions}
        disabled={isPending}
      />

      <p className="text-muted-foreground text-sm">
        L&apos;app non invia email: il riepilogo e il file .ics si condividono a
        mano.
      </p>

      <Button type="submit" disabled={isPending} className="w-fit">
        {isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <CalendarPlus className="size-4" />
        )}
        Pianifica
      </Button>
    </form>
  );
}
