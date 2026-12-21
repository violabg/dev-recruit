"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/rhf-inputs";
import { DirectoryUserSinglePicker } from "@/components/users/directory-user-picker";
import { provisionDirectoryUserAction } from "@/lib/actions/users";
import type { DirectorySearchResult } from "@/lib/services/directory-provisioning";
import { ACTOR_TYPE_LABEL, ACTOR_TYPE_OPTIONS } from "@/lib/presentation/user";
import { routes } from "@/lib/routes";
import {
  provisionDirectoryUserSchema,
  type ProvisionDirectoryUserFormData,
} from "@/lib/schemas/user";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

export function AddDirectoryUserForm() {
  const router = useRouter();
  const { run, isPending } = useAction();
  const [selected, setSelected] = useState<DirectorySearchResult | null>(null);

  const form = useForm<ProvisionDirectoryUserFormData>({
    resolver: zodResolver(provisionDirectoryUserSchema),
    defaultValues: {
      oid: "",
      actor: "interviewer",
    },
  });
  const selectedActor = useWatch({ control: form.control, name: "actor" });

  const handleSelect = (employee: DirectorySearchResult | null) => {
    setSelected(employee);
    form.setValue("oid", employee?.oid ?? "", { shouldValidate: true });
    form.setValue("actor", employee?.actor ?? "interviewer", {
      shouldValidate: true,
    });
  };

  const onSubmit = (values: ProvisionDirectoryUserFormData) => {
    run(() => provisionDirectoryUserAction(values), {
      success: "Dipendente aggiunto",
      onSuccess: ({ userId }) => router.push(routes.admin.user(userId)),
    });
  };

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex flex-col gap-1.5">
        <DirectoryUserSinglePicker
          id="directory-user"
          label="Dipendente Spindox"
          value={selected}
          onSelect={handleSelect}
          disabled={isPending}
          invalid={!!form.formState.errors.oid}
        />
        {form.formState.errors.oid?.message && (
          <p className="text-sm text-destructive">
            {form.formState.errors.oid.message}
          </p>
        )}
      </div>

      {selected && (
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          <p className="font-medium">{selected.displayName}</p>
          <p className="text-muted-foreground">{selected.email}</p>
          {(selected.jobTitle || selected.department) && (
            <p className="text-muted-foreground">
              {[selected.jobTitle, selected.department]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          {selected.localUserId && selected.actor && (
            <p className="mt-1 text-xs text-muted-foreground">
              Già presente in DevRecruit · {ACTOR_TYPE_LABEL[selected.actor]}
            </p>
          )}
        </div>
      )}

      <SelectField
        control={form.control}
        name="actor"
        label="Attore"
        options={ACTOR_TYPE_OPTIONS}
        triggerProps={{ disabled: isPending }}
        required
      />

      <div className="flex justify-end">
        <Button
          type="submit"
          data-agent-confirm={
            selected
              ? `Aggiungere ${selected.displayName} con ruolo ${ACTOR_TYPE_LABEL[selectedActor]}?`
              : "Aggiungere il dipendente selezionato?"
          }
          disabled={isPending || !selected}
        >
          {isPending && <Loader2 className="size-4 animate-spin" />}
          {isPending ? "Salvataggio…" : "Aggiungi dipendente"}
        </Button>
      </div>
    </form>
  );
}
