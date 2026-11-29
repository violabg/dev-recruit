"use client";

import { Button, buttonVariants } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import {
  cancelSessionAction,
  completeSessionAction,
  markSessionNoShowAction,
  startSessionAction,
} from "@/lib/actions/sessions";
import type { SessionPreparationView } from "@/lib/data/sessions";
import { errorMessage, unwrap } from "@/lib/utils/action-result";
import {
  buildSessionIcs,
  buildSessionSummary,
  sessionIcsFileName,
} from "@/lib/utils/session-calendar";
import { CalendarPlus, ClipboardCheck, Copy, Loader2, Radio } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

/** Actions of the session page by status, with the .ics and the summary. */
export function SessionActions({
  session,
  currentUserId,
}: {
  session: SessionPreparationView;
  currentUserId: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const inviteData = {
    sessionId: session.id,
    title: `${session.phase.name} · ${session.position.title}`,
    scheduledAt: session.scheduledAt,
    durationMinutes: session.durationMinutes,
    meetingUrl: session.meetingUrl,
    sequence: session.sequence,
    status: session.status,
    interviewers: session.interviewers.map((interviewer) => ({
      name: interviewer.name,
    })),
  };

  const downloadIcs = () => {
    const blob = new Blob([buildSessionIcs(inviteData)], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = sessionIcsFileName(session.phase.name);
    link.click();
    URL.revokeObjectURL(url);
  };

  const copySummary = async () => {
    await navigator.clipboard.writeText(buildSessionSummary(inviteData));
    toast.success("Riepilogo copiato");
  };

  const run = (action: () => Promise<unknown>, next?: string) => {
    startTransition(async () => {
      try {
        unwrap((await action()) as never);
        toast.success("Sessione aggiornata");
        if (next) router.push(next as never);
        else router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {session.status === "scheduled" && (
        <>
          <Button
            type="button"
            disabled={isPending}
            onClick={() =>
              run(
                () => startSessionAction({ sessionId: session.id }),
                `/dashboard/sessions/${session.id}/live`,
              )
            }
          >
            {isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Radio className="size-4" />
            )}
            Inizia la sessione
          </Button>
          <DeleteWithConfirm
            deleteAction={async () =>
              cancelSessionAction({ sessionId: session.id })
            }
            title="Annullare la sessione?"
            description="La fase torna da pianificare; la sessione resta nella storia."
            label="Annulla"
            variant="outline"
            successMessage="Sessione annullata"
          />
          <DeleteWithConfirm
            deleteAction={async () =>
              markSessionNoShowAction({ sessionId: session.id })
            }
            title="Segnare il candidato come non presentato?"
            description="La fase torna da pianificare; la sessione resta nella storia."
            label="Non presentato"
            variant="outline"
            successMessage="Sessione segnata come non presentata"
          />
        </>
      )}

      {session.status === "in_progress" && (
        <>
          <Link
            href={`/dashboard/sessions/${session.id}/live` as never}
            className={buttonVariants()}
          >
            <Radio className="size-4" />
            Apri la sessione live
          </Link>
          <DeleteWithConfirm
            deleteAction={async () =>
              completeSessionAction({ sessionId: session.id })
            }
            title="Terminare la sessione?"
            description="I riscontri diventano inviabili e l'esercizio viene chiuso."
            label="Termina la sessione"
            variant="outline"
            successMessage="Sessione conclusa"
          />
        </>
      )}

      {session.status === "completed" &&
        session.interviewers.some(
          (interviewer) => interviewer.userId === currentUserId,
        ) && (
          <Link
            href={`/dashboard/sessions/${session.id}/feedback` as never}
            className={buttonVariants()}
          >
            <ClipboardCheck className="size-4" />
            Scrivi i riscontri
          </Link>
        )}

      <Button type="button" variant="outline" size="sm" onClick={downloadIcs}>
        <CalendarPlus className="size-4" />
        .ics
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={copySummary}>
        <Copy className="size-4" />
        Copia riepilogo
      </Button>


    </div>
  );
}
