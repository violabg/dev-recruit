"use client";

import { StatusLine } from "@/components/status-line";
import { Button, buttonVariants } from "@/components/ui/button";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { useAction } from "@/hooks/use-action";
import { settleProposedResumeAction } from "@/lib/actions/candidates";
import { formatShortDate } from "@/lib/utils/dates";

/**
 * A CV sent through the public form with the email of a known candidate: it
 * replaces the current one only when someone accepts it.
 */
export function ProposedResumeNotice({
  candidateId,
  candidateName,
  resume,
  href,
}: {
  candidateId: string;
  candidateName: string;
  resume: { url: string; receivedAt: Date };
  /** Where the proposed file opens */
  href: string;
}) {
  const { run, isPending } = useAction();

  const settle = async (accept: boolean) => {
    const confirmed = await confirmDialog({
      title: accept ? "Usare il nuovo CV?" : "Scartare il nuovo CV?",
      description: accept
        ? `Diventa il CV di ${candidateName} in tutte le sue candidature. Quello attuale viene eliminato.`
        : `Il nuovo file viene eliminato. Resta il CV attuale di ${candidateName}.`,
      confirmLabel: accept ? "Usa il nuovo CV" : "Scarta il nuovo CV",
      pendingLabel: "Attendere...",
      destructive: !accept,
      agentConfirm: `${accept ? "Usare" : "Scartare"} il nuovo CV di ${candidateName}?`,
    });
    if (!confirmed) return;
    run(() => settleProposedResumeAction({ candidateId, url: resume.url, accept }), {
      success: accept ? "CV aggiornato" : "Nuovo CV scartato",
    });
  };

  return (
    <StatusLine
      tone="turn"
      lead="Nuovo CV"
      actions={
        <>
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Apri il nuovo CV
          </a>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => settle(false)}
          >
            Scarta
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending}
            onClick={() => settle(true)}
          >
            Usa questo
          </Button>
        </>
      }
    >
      arrivato il {formatShortDate(resume.receivedAt)} dal form pubblico, con
      questa email. Controlla che sia della stessa persona.
    </StatusLine>
  );
}
