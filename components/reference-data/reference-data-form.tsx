"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { InputField } from "@/components/ui/rhf-inputs";
import {
  createReferenceDataAction,
  updateReferenceDataAction,
} from "@/lib/actions/reference-data";
import { type ReferenceCategory } from "@/lib/constants/reference-categories";
import {
  referenceDataFormSchema,
  type ReferenceDataFormData,
  type ReferenceDataFormInput,
} from "@/lib/schemas/reference-data";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

interface ReferenceDataFormProps {
  category: ReferenceCategory;
  defaultValues?:
    | (Partial<ReferenceDataFormData> & { id?: string })
    | undefined;
  onSuccess?: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function ReferenceDataForm({
  category,
  defaultValues,
  onSuccess,
  onDirtyChange,
}: ReferenceDataFormProps) {
  const { run, isPending } = useAction();
  const itemId = defaultValues?.id;

  const form = useForm<ReferenceDataFormInput, unknown, ReferenceDataFormData>({
    resolver: zodResolver(referenceDataFormSchema),
    defaultValues: {
      category,
      label: defaultValues?.label || "",
      isActive: defaultValues?.isActive ?? true,
      order: defaultValues?.order ?? 0,
    },
  });

  const { isDirty } = form.formState;

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  const create = async (data: ReferenceDataFormData, confirmed = false) => {
    const result = await run(() => createReferenceDataAction({ ...data, confirmed }), {
      success: (done) => (done.unconfirmed ? "" : "Elemento creato"),
    });
    if (!result) return;
    if (!result.unconfirmed) {
      onSuccess?.();
      return;
    }
    const { kind, label } = result.unconfirmed;
    const confirm = await confirmDialog({
      title: kind === "alias" ? `«${label}» è già nell'elenco` : `Forse intendi «${label}»?`,
      description:
        kind === "alias"
          ? `«${data.label}» è un altro nome di «${label}», che è già nell'elenco. Aggiungilo solo se indica una cosa diversa.`
          : `«${data.label}» è molto simile a «${label}», che è già nell'elenco. Aggiungilo solo se indica una cosa diversa.`,
      confirmLabel: "Aggiungi comunque",
      destructive: false,
    });
    if (confirm) await create(data, true);
  };

  const onSubmit = (data: ReferenceDataFormData) => {
    if (!itemId) return create(data);
    run(() => updateReferenceDataAction({ ...data, id: itemId }), {
      success: "Elemento aggiornato",
      onSuccess: () => onSuccess?.(),
    });
  };

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
      noValidate
    >
      <InputField
        control={form.control}
        name="label"
        label="Etichetta"
        placeholder="Inserisci l'etichetta"
        required
      />

      <Button type="submit" loading={isPending}>
        {itemId ? "Aggiorna" : "Crea"}
      </Button>
    </form>
  );
}
