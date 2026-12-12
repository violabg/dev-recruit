"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { rescheduleSessionAction } from "@/lib/actions/sessions";
import type { UserOption } from "@/lib/data/users";
import {
  rescheduleSessionSchema,
  type RescheduleSessionInput,
} from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import {
  SessionWhenFields,
  toDateTimeLocalValue,
  withLocalScheduledAt,
} from "./session-when-fields";

export type RescheduleSessionDefaults = {
  id: string;
  scheduledAt: Date | string;
  durationMinutes: number;
  meetingUrl: string | null;
  interviewerIds: string[];
};

export function RescheduleSessionDialog({
  open,
  onOpenChange,
  session,
  users,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: RescheduleSessionDefaults;
  users: UserOption[];
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const form = useForm<RescheduleSessionInput>({
    resolver: withLocalScheduledAt(zodResolver(rescheduleSessionSchema)),
    values: {
      sessionId: session.id,
      scheduledAt: toDateTimeLocalValue(session.scheduledAt),
      durationMinutes: session.durationMinutes,
      meetingUrl: session.meetingUrl ?? "",
      interviewerIds: session.interviewerIds,
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    run(() => rescheduleSessionAction(values), {
      success: "Sessione aggiornata",
      onSuccess: () => {
        onOpenChange(false);
        router.refresh();
      },
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen, details) => {
        if (
          !nextOpen &&
          (isPending ||
            (details.reason === "outside-press" && form.formState.isDirty))
        ) {
          details.cancel();
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Riprogramma la sessione</DialogTitle>
          <DialogDescription>
            Cambia data, durata, link e intervistatori. I riscontri già scritti
            restano.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <SessionWhenFields
            control={form.control}
            errors={form.formState.errors}
            users={users}
            disabled={isPending}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              Annulla
            </Button>
            <Button type="submit" size="sm" loading={isPending}>
              Salva modifiche
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
