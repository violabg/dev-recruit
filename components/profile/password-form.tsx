"use client";

import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PasswordField } from "@/components/ui/rhf-inputs";
import { updatePasswordAction } from "@/lib/actions/profile";
import { ChangePasswordFormData, changePasswordSchema } from "@/lib/schemas";
import { cn } from "cn";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

type PasswordFormProps = {
  className?: string;
} & React.ComponentPropsWithoutRef<"div">;

export const PasswordForm = ({ className, ...props }: PasswordFormProps) => {
  const { run, isPending } = useAction();
  const router = useRouter();

  const form = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
  });

  const { handleSubmit, reset } = form;

  const onSubmit = (values: ChangePasswordFormData) => {
    run(() => updatePasswordAction(values), {
      success: "Password aggiornata con successo",
      error: "Errore nell'aggiornamento della password",
      onSuccess: () => {
        reset();
        router.push(routes.profile());
      },
    });
  };

  return (
    <div className={cn("w-full", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle>Cambia Password</CardTitle>
          <CardDescription>
            Aggiorna la password del tuo account per mantenere la sicurezza
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-col gap-6"
            noValidate
          >
            <div className="flex flex-col gap-4">
              <PasswordField
                control={form.control}
                name="current_password"
                label="Password Attuale"
                required
                placeholder="Inserisci la password attuale"
                disabled={isPending}
              />

              <PasswordField
                control={form.control}
                name="new_password"
                label="Nuova Password"
                required
                placeholder="Inserisci la nuova password"
                disabled={isPending}
              />

              <PasswordField
                control={form.control}
                name="confirm_password"
                label="Conferma Nuova Password"
                required
                placeholder="Conferma la nuova password"
                disabled={isPending}
              />
            </div>

            <Button type="submit" disabled={isPending} className="w-full">
              {isPending ? "Aggiornamento..." : "Aggiorna Password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
