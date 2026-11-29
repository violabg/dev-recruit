"use client";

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
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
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
  const [isPending, startTransition] = useTransition();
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
    startTransition(async () => {
      try {
        unwrap(await rescheduleSessionAction(values));
        toast.success("Sessione aggiornata");
        onOpenChange(false);
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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
            setValue={form.setValue}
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
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva modifiche
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
