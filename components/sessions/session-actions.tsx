"use client";
import type { Route } from "next";
import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import type { ActionResult } from "@/lib/utils/action-result";

import { CompleteSessionButton } from "@/components/sessions/complete-session-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import {
  cancelSessionAction,
  markSessionNoShowAction,
  startSessionAction,
} from "@/lib/actions/sessions";
import type { SessionPreparationView } from "@/lib/data/sessions";
import {
  buildSessionIcs,
  buildSessionSummary,
  sessionIcsFileName,
} from "@/lib/utils/session-calendar";
import { CalendarPlus, ClipboardCheck, Copy, Radio } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { questionsGuard } from "./unsaved-questions";

/** Actions of the session page by status, with the .ics and the summary. */
export function SessionActions({
  session,
  currentUserId,
  myFeedbackSubmitted = false,
  showApplicationLink = false,
}: {
  session: SessionPreparationView;
  currentUserId: string;
  myFeedbackSubmitted?: boolean;
  showApplicationLink?: boolean;
}) {
  const router = useRouter();
  const { run: runAction, isPending } = useAction();
  const isInterviewer = session.interviewers.some(
    (interviewer) => interviewer.userId === currentUserId,
  );
  const isActive =
    session.status === "scheduled" || session.status === "in_progress";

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
    try {
      await navigator.clipboard.writeText(buildSessionSummary(inviteData));
      toast.success("Riepilogo copiato");
    } catch {
      toast.error("Impossibile copiare negli appunti");
    }
  };

  /** Unsaved question edits: save them, or discard them, before starting; or stay */
  const start = async () => {
    const guard = questionsGuard(session.id);
    if (guard?.dirty) {
      const saveFirst = await confirmDialog({
        title: "Domande non salvate",
        description:
          "Hai modificato le domande personalizzate senza salvarle. Salvale prima di iniziare? Con «Scarta» la sessione inizia con le domande salvate; chiudi per restare qui.",
        confirmLabel: "Salva e inizia",
        cancelLabel: "Scarta e inizia",
        agentConfirm: "Salvare le domande personalizzate e iniziare la sessione?",
      });
      if (saveFirst) {
        if (!(await guard.save())) return;
      } else {
        const discard = await confirmDialog({
          title: "Scartare le modifiche?",
          description: "Le modifiche non salvate alle domande andranno perse.",
          confirmLabel: "Scarta e inizia",
          cancelLabel: "Resta sulla pagina",
          destructive: true,
          agentConfirm:
            "Scartare le modifiche non salvate alle domande e iniziare la sessione?",
        });
        if (!discard) return;
        guard.discard();
      }
    }
    await run(
      () => startSessionAction({ sessionId: session.id }),
      routes.sessionLive(session.id),
    );
  };

  const run = (action: () => Promise<ActionResult | void>, next?: Route) =>
    runAction(action, {
      success: "Sessione aggiornata",
      onSuccess: () => {
        if (next) router.push(next);
        else router.refresh();
      },
    });

  return (
    <>
      {session.status === "scheduled" && (
        <>
          <Button
            type="button"
            variant={isInterviewer ? "default" : "outline"}
            size="sm"
            loading={isPending}
            onClick={start}
          >
            {!isPending && <Radio className="size-4" />}
            Inizia la sessione
          </Button>
          <DeleteWithConfirm
            deleteAction={async () =>
              cancelSessionAction({ sessionId: session.id })
            }
            title="Annullare la sessione?"
            description="La fase torna da pianificare; la sessione resta nella storia."
            label="Annulla sessione"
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
            href={routes.sessionLive(session.id)}
            className={buttonVariants({
              variant: isInterviewer ? "default" : "outline",
              size: "sm",
            })}
          >
            <Radio className="size-4" />
            Apri la sessione live
          </Link>
          <CompleteSessionButton
            sessionId={session.id}
            size="sm"
            onSuccess={() => router.refresh()}
          />
        </>
      )}

      {session.status === "completed" && isInterviewer && (
        <Link
          href={routes.sessionFeedback(session.id)}
          className={buttonVariants({
            variant: myFeedbackSubmitted ? "outline" : "default",
            size: "sm",
          })}
        >
          <ClipboardCheck className="size-4" />
          {myFeedbackSubmitted ? "Vedi i riscontri" : "Scrivi i riscontri"}
        </Link>
      )}

      {showApplicationLink && (
        <Link
          href={routes.application(session.applicationId)}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Vai alla candidatura
        </Link>
      )}

      {isActive && (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={downloadIcs}
          >
            <CalendarPlus className="size-4" />
            .ics
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={copySummary}
          >
            <Copy className="size-4" />
            Copia riepilogo
          </Button>
        </>
      )}


    </>
  );
}
