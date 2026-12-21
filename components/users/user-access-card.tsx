"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { TextareaField } from "@/components/ui/rhf-inputs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  banUserAction,
  deleteUserAction,
  setUserActorAction,
  unbanUserAction,
} from "@/lib/actions/users";
import type { SelectableUser, UserDetail } from "@/lib/data/users";
import {
  ACTOR_TYPE_LABEL,
  ACTOR_TYPE_OPTIONS,
  getUserStatusPresentation,
} from "@/lib/presentation/user";
import { routes } from "@/lib/routes";
import {
  actorTypeSchema,
  banUserSchema,
  type BanUserFormData,
} from "@/lib/schemas";
import type { UserDeletionSummary } from "@/lib/services/user-deletion";
import type { ActionResult } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

type UserAccessCardProps = {
  user: UserDetail;
  isSelf: boolean;
  deletionSummary: UserDeletionSummary;
  reassignCandidates: SelectableUser[];
  defaultRecipientId: string;
};

export function UserAccessCard({
  user,
  isSelf,
  deletionSummary,
  reassignCandidates,
  defaultRecipientId,
}: UserAccessCardProps) {
  const router = useRouter();
  const { run: runAction, isPending } = useAction();
  const [banOpen, setBanOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const actorId = useId();
  const status = getUserStatusPresentation(user.banned);

  const run = (
    call: () => Promise<ActionResult>,
    successMessage: string,
    onSuccess?: () => void,
  ) => {
    runAction(call, {
      success: successMessage,
      onSuccess,
    });
  };

  const handleActorChange = (value: string | null) => {
    const parsed = actorTypeSchema.safeParse(value);
    if (!parsed.success || parsed.data === user.actor) return;
    run(() => setUserActorAction(user.id, parsed.data), "Attore aggiornato");
  };

  const handleUnban = () => {
    run(() => unbanUserAction(user.id), "Utente sbloccato");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Accesso</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Stato</span>
            <span className={cn(BADGE_CLASS, status.className)}>
              {status.label}
            </span>
          </div>
          {user.banned && user.banReason && (
            <p className="text-muted-foreground text-sm">
              Motivo: {user.banReason}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor={actorId} className="font-bold">
            Attore
          </Label>
          <Select
            items={ACTOR_TYPE_OPTIONS}
            value={user.actor}
            onValueChange={handleActorChange}
            disabled={isSelf || isPending}
          >
            <SelectTrigger
              id={actorId}
              className="w-full @2xl/page:w-60"
              data-agent-confirm={`Cambiare l'attore di ${user.name}?`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACTOR_TYPE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap gap-2">
          {user.banned ? (
            <Button
              type="button"
              variant="outline"
              data-agent-confirm={`Sbloccare l'utente ${user.name}?`}
              disabled={isPending}
              onClick={handleUnban}
            >
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Sblocca utente
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={isSelf || isPending}
              onClick={() => setBanOpen(true)}
            >
              Blocca utente
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={isSelf || isPending}
            onClick={() => setDeleteOpen(true)}
          >
            Elimina utente
          </Button>
        </div>

        {isSelf && (
          <p className="text-muted-foreground text-sm">
            Non puoi cambiare il tuo attore né bloccare o eliminare il tuo
            account
          </p>
        )}
      </CardContent>

      <BanUserDialog
        open={banOpen}
        onOpenChange={setBanOpen}
        isPending={isPending}
        onSubmit={(values, reset) =>
          run(() => banUserAction(user.id, values), "Utente bloccato", () => {
            reset();
            setBanOpen(false);
          })
        }
      />

      <DeleteUserDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        userName={user.name}
        summary={deletionSummary}
        candidates={reassignCandidates}
        defaultRecipientId={defaultRecipientId}
        isPending={isPending}
        onConfirm={(reassignToUserId) =>
          run(
            () =>
              deleteUserAction(
                user.id,
                reassignToUserId ? { reassignToUserId } : undefined,
              ),
            "Utente eliminato",
            () => {
              setDeleteOpen(false);
              router.push(routes.admin.users());
            },
          )
        }
      />
    </Card>
  );
}

function BanUserDialog({
  open,
  onOpenChange,
  isPending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPending: boolean;
  onSubmit: (values: BanUserFormData, reset: () => void) => void;
}) {
  const form = useForm<BanUserFormData>({
    resolver: zodResolver(banUserSchema),
    defaultValues: { reason: "" },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Blocca utente</DialogTitle>
          <DialogDescription>
            Il blocco chiude tutte le sessioni dell&apos;utente.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit((values) =>
            onSubmit(values, () => form.reset()),
          )}
          className="flex flex-col gap-4"
          noValidate
        >
          <TextareaField
            control={form.control}
            name="reason"
            label="Motivo"
            disabled={isPending}
            required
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
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              data-agent-confirm="Bloccare l'utente e chiudere tutte le sue sessioni?"
              disabled={isPending}
            >
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Conferma blocco
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function formatCount(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function DeleteUserDialog({
  open,
  onOpenChange,
  userName,
  summary,
  candidates,
  defaultRecipientId,
  isPending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userName: string;
  summary: UserDeletionSummary;
  candidates: SelectableUser[];
  defaultRecipientId: string;
  isPending: boolean;
  onConfirm: (reassignToUserId?: string) => void;
}) {
  const recipientSelectId = useId();
  const hasInterviewRefs = summary.totalInterviewRefs > 0;
  const hasTransferableRefs = summary.totalTransferableRefs > 0;
  const requiresOwner = summary.transferableRefs.ownedPositions > 0;

  const eligibleRecipients = useMemo(
    () =>
      requiresOwner
        ? candidates.filter(
            (candidate) =>
              candidate.actor === "owner" || candidate.actor === "admin",
          )
        : candidates,
    [candidates, requiresOwner],
  );

  const initialRecipientId = useMemo(() => {
    if (
      eligibleRecipients.some((entry) => entry.id === defaultRecipientId)
    ) {
      return defaultRecipientId;
    }
    return eligibleRecipients[0]?.id ?? "";
  }, [defaultRecipientId, eligibleRecipients]);

  const [selectedRecipientId, setSelectedRecipientId] =
    useState(initialRecipientId);

  const effectiveRecipientId = eligibleRecipients.some(
    (entry) => entry.id === selectedRecipientId,
  )
    ? selectedRecipientId
    : initialRecipientId;

  const interviewLines = [
    summary.interviewRefs.phaseInterviewers > 0
      ? formatCount(
          summary.interviewRefs.phaseInterviewers,
          "fase predefinita",
          "fasi predefinite",
        )
      : null,
    summary.interviewRefs.sessionInterviewers > 0
      ? formatCount(
          summary.interviewRefs.sessionInterviewers,
          "sessione di colloquio",
          "sessioni di colloquio",
        )
      : null,
    summary.interviewRefs.sessionFeedbacks > 0
      ? formatCount(
          summary.interviewRefs.sessionFeedbacks,
          "riscontro inviato",
          "riscontri inviati",
        )
      : null,
  ].filter(Boolean) as string[];

  const transferableLines = [
    summary.transferableRefs.ownedPositions > 0
      ? formatCount(
          summary.transferableRefs.ownedPositions,
          "posizione come responsabile",
          "posizioni come responsabile",
        )
      : null,
    summary.transferableRefs.positions > 0
      ? formatCount(
          summary.transferableRefs.positions,
          "posizione creata",
          "posizioni create",
        )
      : null,
    summary.transferableRefs.candidates > 0
      ? formatCount(
          summary.transferableRefs.candidates,
          "candidato creato",
          "candidati creati",
        )
      : null,
    summary.transferableRefs.exercises > 0
      ? formatCount(
          summary.transferableRefs.exercises,
          "esercizio creato",
          "esercizi creati",
        )
      : null,
    summary.transferableRefs.questions > 0
      ? formatCount(
          summary.transferableRefs.questions,
          "domanda creata",
          "domande create",
        )
      : null,
    summary.transferableRefs.evaluations > 0
      ? formatCount(
          summary.transferableRefs.evaluations,
          "valutazione creata",
          "valutazioni create",
        )
      : null,
  ].filter(Boolean) as string[];

  const recipientItems = eligibleRecipients.map((candidate) => ({
    value: candidate.id,
    label: `${candidate.name} · ${ACTOR_TYPE_LABEL[candidate.actor]}`,
  }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Elimina utente</DialogTitle>
          <DialogDescription>
            {hasInterviewRefs
              ? `${userName} non può essere eliminato perché partecipa a colloqui.`
              : hasTransferableRefs
                ? `Prima di eliminare ${userName}, scegli a chi trasferire i dati collegati.`
                : `L'eliminazione di ${userName} è definitiva e chiude tutte le sue sessioni.`}
          </DialogDescription>
        </DialogHeader>

        {hasInterviewRefs ? (
          <div className="flex flex-col gap-3 text-sm">
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {interviewLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="text-muted-foreground">
              Per impedire l&apos;accesso preservando lo storico dei colloqui,
              usa <strong>Blocca utente</strong>.
            </p>
            <div className="flex justify-end pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Chiudi
              </Button>
            </div>
          </div>
        ) : hasTransferableRefs ? (
          <div className="flex flex-col gap-4 text-sm">
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {transferableLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {eligibleRecipients.length > 0 ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor={recipientSelectId} className="font-medium">
                  Trasferisci dati a
                </Label>
                <Select
                  items={recipientItems}
                  value={effectiveRecipientId}
                  onValueChange={(value) => {
                    if (value) setSelectedRecipientId(value);
                  }}
                  disabled={isPending}
                >
                  <SelectTrigger id={recipientSelectId} className="w-full">
                    <SelectValue placeholder="Seleziona un utente attivo" />
                  </SelectTrigger>
                  <SelectContent>
                    {recipientItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <p className="text-destructive">
                {requiresOwner
                  ? "Nessun altro Responsabile o Amministratore attivo disponibile per ricevere le posizioni."
                  : "Nessun altro utente attivo disponibile per ricevere i dati."}
              </p>
            )}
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
              <Button
                type="button"
                variant="destructive"
                size="sm"
                data-agent-confirm={`Trasferire i dati ed eliminare definitivamente l'utente ${userName}?`}
                disabled={isPending || !effectiveRecipientId}
                onClick={() => onConfirm(effectiveRecipientId)}
              >
                {isPending && <Loader2 className="size-4 animate-spin" />}
                Trasferisci ed elimina
              </Button>
            </div>
          </div>
        ) : (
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
            <Button
              type="button"
              variant="destructive"
              size="sm"
              data-agent-confirm={`Eliminare definitivamente l'utente ${userName}?`}
              disabled={isPending}
              onClick={() => onConfirm()}
            >
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Conferma eliminazione
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
