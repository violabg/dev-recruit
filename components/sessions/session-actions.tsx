"use client";
import type { Route } from "next";
import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import type { ActionResult } from "@/lib/utils/action-result";

import { StatusLine } from "@/components/status-line";
import { CompleteSessionButton } from "@/components/sessions/complete-session-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import {
  cancelSessionAction,
  markSessionNoShowAction,
  startSessionAction,
} from "@/lib/actions/sessions";
import type { SessionPreparationView } from "@/lib/data/sessions";
import { OVERDUE_SESSION_PRESENTATION } from "@/lib/presentation/session";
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

/** What the viewer may do on the session; the server checks it again. */
export type SessionPermissions = {
  /** Panel or admin: starts and ends the session */
  conducts: boolean;
  /** Responsible or admin: cancels it */
  organizes: boolean;
};

/** Where the session stands and the next step, as the one prominent action. */
export function SessionStatusLine({
  session,
  isInterviewer,
  conducts,
  myFeedbackSubmitted,
  overdue = false,
}: {
  session: SessionPreparationView;
  /** Planned, and its time went by without a start */
  overdue?: boolean;
  isInterviewer: boolean;
  myFeedbackSubmitted: boolean;
} & Pick<SessionPermissions, "conducts">) {
  const router = useRouter();
  const { run: runAction, isPending } = useAction();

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
      },
    });

  if (session.status === "scheduled") {
    return (
      <StatusLine
        tone={overdue ? "waiting" : isInterviewer ? "turn" : "neutral"}
        lead={
          overdue
            ? OVERDUE_SESSION_PRESENTATION.label
            : isInterviewer
              ? "Tocca a te"
              : "Sessione pianificata"
        }
        actions={
          conducts && (
            <Button
              type="button"
              variant={isInterviewer ? "default" : "outline"}
              loading={isPending}
              onClick={start}
            >
              {!isPending && <Radio className="size-4" />}
              Inizia la sessione
            </Button>
          )
        }
      >
        {overdue
          ? "l'orario è passato: inizia la sessione, riprogrammala o segna Non presentato"
          : isInterviewer
            ? "rivedi CV e materiale, poi inizia quando apri la riunione"
            : "la inizia uno degli intervistatori. Invia l'invito con .ics o Copia riepilogo"}
      </StatusLine>
    );
  }

  if (session.status === "in_progress") {
    return (
      <StatusLine
        tone={isInterviewer ? "turn" : "waiting"}
        lead="Sessione in corso"
        actions={
          <>
            {conducts && <CompleteSessionButton sessionId={session.id} />}
            <Link
              href={routes.sessionLive(session.id)}
              className={buttonVariants({
                variant: isInterviewer ? "default" : "outline",
              })}
            >
              <Radio className="size-4" />
              Apri la sessione live
            </Link>
          </>
        }
      />
    );
  }

  if (session.status === "completed") {
    const toWrite = isInterviewer && !myFeedbackSubmitted;
    return (
      <StatusLine
        tone={toWrite ? "turn" : "done"}
        lead={toWrite ? "Tocca a te" : "Sessione conclusa"}
        actions={
          <Link
            href={routes.sessionFeedback(session.id)}
            className={buttonVariants({
              variant: toWrite ? "default" : "outline",
            })}
          >
            <ClipboardCheck className="size-4" />
            {toWrite ? "Scrivi i riscontri" : "Vedi i riscontri"}
          </Link>
        }
      >
        {toWrite ? "la sessione è conclusa, manca il tuo riscontro" : null}
      </StatusLine>
    );
  }

  return (
    <StatusLine
      lead={
        session.status === "no_show"
          ? "Non presentato"
          : "Sessione annullata"
      }
    >
      la fase si può pianificare di nuovo dalla candidatura
    </StatusLine>
  );
}

/** The invite to share and, on the side, the ways a planned session falls through. */
export function SessionSecondaryActions({
  session,
  conducts,
  organizes,
}: { session: SessionPreparationView } & SessionPermissions) {
  if (session.status !== "scheduled" && session.status !== "in_progress") {
    return null;
  }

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

  return (
    <div className="flex flex-wrap items-center gap-2 border-t pt-4">
      <Button type="button" variant="outline" size="sm" onClick={downloadIcs}>
        <CalendarPlus className="size-4" />
        .ics
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={copySummary}>
        <Copy className="size-4" />
        Copia riepilogo
      </Button>
      {session.status === "scheduled" && (
        <>
          {(conducts || organizes) && (
            <DeleteWithConfirm
              deleteAction={async () =>
                markSessionNoShowAction({ sessionId: session.id })
              }
              title="Segnare «Non presentato»?"
              description="La fase torna da pianificare; la sessione resta nella storia."
              label="Non presentato"
              confirmLabel="Segna non presentato"
              successMessage="Sessione segnata come non presentata"
            >
              <Button type="button" variant="ghost" size="sm">
                Non presentato
              </Button>
            </DeleteWithConfirm>
          )}
          {organizes && (
            <DeleteWithConfirm
              deleteAction={async () =>
                cancelSessionAction({ sessionId: session.id })
              }
              title="Annullare la sessione?"
              description="La fase torna da pianificare; la sessione resta nella storia."
              label="Annulla sessione"
              confirmLabel="Conferma annullamento"
              successMessage="Sessione annullata"
            >
              <Button type="button" variant="ghost" size="sm">
                Annulla sessione
              </Button>
            </DeleteWithConfirm>
          )}
        </>
      )}
    </div>
  );
}
