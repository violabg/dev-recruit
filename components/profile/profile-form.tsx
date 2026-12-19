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
import { Input } from "@/components/ui/input";
import { InputField } from "@/components/ui/rhf-inputs";
import { updateProfileAction } from "@/lib/actions/profile";
import type { Profile } from "@/lib/data/profile";
import { ProfileFormData, profileSchema } from "@/lib/schemas";
import { cn } from "cn";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

type ProfileFormValues = ProfileFormData;

type ProfileFormProps = {
  profile: Profile | null;
  userEmail?: string | null;
  className?: string;
} & React.ComponentPropsWithoutRef<"div">;

export const ProfileForm = ({
  profile,
  userEmail,
  className,
  ...props
}: ProfileFormProps) => {
  const { run, isPending } = useAction();
  const router = useRouter();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: profile?.fullName || "",
      user_name: profile?.userName || "",
    },
  });

  const { handleSubmit } = form;

  const onSubmit = (values: ProfileFormValues) => {
    run(() => updateProfileAction(values), {
      success: "Profilo aggiornato con successo",
      error: "Errore nell'aggiornamento del profilo",
      onSuccess: () => router.push(routes.profile()),
    });
  };

  return (
    <div className={cn("w-full", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle>Informazioni Profilo</CardTitle>
          <CardDescription>
            Gestisci le informazioni del tuo profilo personale
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-col gap-6"
            noValidate
          >
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="profile-email" className="font-medium text-sm">
                  Email
                </label>
                <Input id="profile-email" value={userEmail || ""} disabled />
                <p className="text-muted-foreground text-xs">
                  L&apos;email non può essere modificata
                </p>
              </div>

              <InputField
                control={form.control}
                name="full_name"
                label="Nome Completo"
                required
                placeholder="Il tuo nome completo"
                disabled={isPending}
              />

              <InputField
                control={form.control}
                name="user_name"
                label="Nome Utente"
                required
                placeholder="Il tuo nome utente"
                disabled={isPending}
              />
            </div>

            <Button type="submit" disabled={isPending} className="w-full">
              {isPending ? "Aggiornamento..." : "Aggiorna Profilo"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
