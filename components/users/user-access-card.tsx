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
import { PasswordField, TextareaField } from "@/components/ui/rhf-inputs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  banUserAction,
  setUserActorAction,
  setUserEmailVerifiedAction,
  setUserPasswordAction,
  unbanUserAction,
} from "@/lib/actions/users";
import type { UserDetail } from "@/lib/data/users";
import {
  actorTypeSchema,
  banUserSchema,
  setUserPasswordSchema,
  type BanUserFormData,
  type SetUserPasswordFormData,
} from "@/lib/schemas";
import type { ActionResult } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import {
  ACTOR_TYPE_OPTIONS,
  getUserStatusPresentation,
} from "@/lib/presentation/user";

const BADGE_CLASS = "rounded-full px-2 py-1 text-xs font-medium";

type UserAccessCardProps = {
  user: UserDetail;
  /** The viewed user is the signed-in administrator */
  isSelf: boolean;
  /** POC flag on: the login-only controls stay hidden */
  poc: boolean;
};

/**
 * Actor, block/unblock and, only with the POC flag off, email verification and
 * password reset of one user. On one's own record the actor and the block are
 * disabled (the server refuses them too).
 */
export function UserAccessCard({ user, isSelf, poc }: UserAccessCardProps) {
  const router = useRouter();
  const { run: runAction, isPending } = useAction();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [banOpen, setBanOpen] = useState(false);
  const actorId = useId();
  const verifiedId = useId();
  const status = getUserStatusPresentation(user.banned);

  const run = (
    call: () => Promise<ActionResult>,
    successMessage: string,
    onSuccess?: () => void,
  ) => {
    runAction(call, {
      success: successMessage,
      onSuccess: () => {
        onSuccess?.();
        router.refresh();
      },
    });
  };

  const handleActorChange = (value: string | null) => {
    const parsed = actorTypeSchema.safeParse(value);
    if (!parsed.success || parsed.data === user.actor) return;
    run(() => setUserActorAction(user.id, parsed.data), "Attore aggiornato");
  };

  const handleVerifiedChange = (checked: boolean) => {
    run(
      () => setUserEmailVerifiedAction(user.id, checked),
      "Verifica aggiornata",
    );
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
            <SelectTrigger id={actorId} className="w-full @2xl/page:w-60">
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

        {!poc && (
          <div className="flex flex-col gap-2 p-3 border rounded-lg">
            <div className="flex justify-between items-center gap-4">
              <Label htmlFor={verifiedId} className="text-base">
                Email verificata
              </Label>
              <Switch
                id={verifiedId}
                checked={user.emailVerified}
                onCheckedChange={handleVerifiedChange}
                disabled={isSelf || isPending}
              />
            </div>
            <p className="text-muted-foreground text-sm">
              Senza email verificata l&apos;utente non può accedere; le sessioni
              aperte restano finché non le chiudi
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {!poc && (
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setPasswordOpen(true)}
            >
              Reimposta password
            </Button>
          )}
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
        </div>

        {isSelf && (
          <p className="text-muted-foreground text-sm">
            Non puoi cambiare il tuo attore né bloccare il tuo account
          </p>
        )}
      </CardContent>

      {!poc && (
        <ResetPasswordDialog
          open={passwordOpen}
          onOpenChange={setPasswordOpen}
          isPending={isPending}
          onSubmit={(values, reset) =>
            run(
              () => setUserPasswordAction(user.id, values),
              "Password reimpostata: comunicala all'utente",
              () => {
                reset();
                setPasswordOpen(false);
              },
            )
          }
        />
      )}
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
    </Card>
  );
}

function ResetPasswordDialog({
  open,
  onOpenChange,
  isPending,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPending: boolean;
  onSubmit: (values: SetUserPasswordFormData, reset: () => void) => void;
}) {
  const form = useForm<SetUserPasswordFormData>({
    resolver: zodResolver(setUserPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reimposta password</DialogTitle>
          <DialogDescription>
            Scegli una nuova password e comunicala a mano all&apos;utente:
            l&apos;app non invia email.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit((values) =>
            onSubmit(values, () => form.reset()),
          )}
          className="flex flex-col gap-4"
          noValidate
        >
          <PasswordField
            control={form.control}
            name="password"
            label="Nuova password"
            autoComplete="new-password"
            disabled={isPending}
            required
          />
          <PasswordField
            control={form.control}
            name="confirmPassword"
            label="Conferma password"
            autoComplete="new-password"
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
              size="sm"
              data-agent-confirm="Salvare la nuova password per questo utente?"
              disabled={isPending}
            >
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva nuova password
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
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
