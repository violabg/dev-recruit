"use client";

import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import {
  InputField,
  PasswordField,
  SelectField,
  SwitchField,
} from "@/components/ui/rhf-inputs";
import { createUserAction } from "@/lib/actions/users";
import { createUserSchema, type CreateUserFormData } from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ACTOR_TYPE_OPTIONS } from "@/lib/presentation/user";

type CreateUserFormInput = z.input<typeof createUserSchema>;

export function CreateUserForm() {
  const router = useRouter();
  const { run, isPending } = useAction();

  // A create form: nothing on the server rewrites it, so defaultValues is fine
  const form = useForm<CreateUserFormInput, unknown, CreateUserFormData>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      actor: "interviewer",
      emailVerified: true,
    },
  });

  const onSubmit = (values: CreateUserFormData) => {
    run(() => createUserAction(values), {
      success: "Utente creato",
      onSuccess: ({ userId }) =>
        router.push(routes.admin.user(userId)),
    });
  };

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="gap-4 grid grid-cols-1 @3xl/page:grid-cols-2">
        <InputField
          control={form.control}
          name="firstName"
          label="Nome"
          autoComplete="off"
          disabled={isPending}
          required
        />
        <InputField
          control={form.control}
          name="lastName"
          label="Cognome"
          autoComplete="off"
          disabled={isPending}
          required
        />
      </div>
      <InputField
        control={form.control}
        name="email"
        type="email"
        label="Email"
        autoComplete="off"
        disabled={isPending}
        required
      />
      <PasswordField
        control={form.control}
        name="password"
        label="Password iniziale"
        autoComplete="new-password"
        disabled={isPending}
        required
      />
      <SelectField
        control={form.control}
        name="actor"
        label="Attore"
        options={ACTOR_TYPE_OPTIONS}
        triggerProps={{ disabled: isPending }}
        required
      />
      <SwitchField
        control={form.control}
        name="emailVerified"
        label="Email verificata"
        description="Se attiva, l'utente può accedere subito"
        disabled={isPending}
      />
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending && <Loader2 className="size-4 animate-spin" />}
          {isPending ? "Creazione…" : "Crea utente"}
        </Button>
      </div>
    </form>
  );
}
