"use client";

import { StatusLine } from "@/components/status-line";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAction } from "@/hooks/use-action";
import { setCandidateNotifiedAction } from "@/lib/actions/applications";
import { formatShortDate } from "@/lib/utils/dates";

/**
 * On a closed application: whether the candidate knows the outcome. The email
 * is written in the person's own mail program, then marked here.
 */
export function CandidateNotice({
  applicationId,
  notifiedAt,
  mailHref,
}: {
  applicationId: string;
  notifiedAt: Date | null;
  mailHref: string;
}) {
  const { run, isPending } = useAction();
  const mark = (notified: boolean) =>
    run(() => setCandidateNotifiedAction({ applicationId, notified }), {
      success: notified ? "Candidato avvisato" : "Candidato da avvisare",
    });

  if (notifiedAt) {
    return (
      <StatusLine
        tone="done"
        lead="Candidato avvisato"
        actions={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => mark(false)}
          >
            Non è stato avvisato
          </Button>
        }
      >
        il {formatShortDate(notifiedAt)}
      </StatusLine>
    );
  }

  return (
    <StatusLine
      tone="turn"
      lead="Candidato da avvisare"
      actions={
        <>
          <a href={mailHref} className={buttonVariants({ variant: "outline" })}>
            Scrivi l&apos;email
          </a>
          <Button type="button" loading={isPending} onClick={() => mark(true)}>
            Segna come avvisato
          </Button>
        </>
      }
    >
      l&apos;app non invia email: scrivigli com&apos;è andata, poi segnalo qui
    </StatusLine>
  );
}
