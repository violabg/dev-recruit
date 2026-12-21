"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";
import { oauthErrorMessage } from "@/lib/utils/auth-errors";
import { cn } from "cn";
import { AlertCircle, Loader2 } from "lucide-react";
import { useState, useTransition } from "react";

type LoginFormProps = React.ComponentPropsWithoutRef<"div"> & {
  errorCode?: string;
  callbackUrl?: string;
};

export function LoginForm({
  className,
  errorCode,
  callbackUrl = "/dashboard",
  ...props
}: LoginFormProps) {
  const [isPending, startTransition] = useTransition();
  const [localError, setLocalError] = useState<string | null>(null);
  const displayedError =
    localError ?? (errorCode ? oauthErrorMessage(errorCode) : null);

  const handleMicrosoftLogin = () => {
    setLocalError(null);
    startTransition(async () => {
      try {
        const result = await authClient.signIn.social({
          provider: "microsoft",
          callbackURL: callbackUrl,
          errorCallbackURL: "/auth/login",
        });

        if (result?.error) {
          setLocalError(oauthErrorMessage(result.error.code));
        }
      } catch {
        setLocalError(oauthErrorMessage(undefined));
      }
    });
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="font-title font-normal text-2xl">
            Accedi
          </CardTitle>
          <CardDescription>
            Usa il tuo account aziendale Spindox per accedere a DevRecruit
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {displayedError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{displayedError}</span>
            </div>
          )}
          <Button
            type="button"
            className="w-full"
            disabled={isPending}
            onClick={handleMicrosoftLogin}
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {isPending ? "Reindirizzamento..." : "Accedi con Microsoft"}
          </Button>
          <p className="text-muted-foreground text-xs text-center">
            Al primo accesso entri come Intervistatore. Per richiedere il ruolo
            Responsabile o Amministratore contatta un amministratore.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
