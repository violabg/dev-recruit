"use client";

import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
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

  const onSubmit = (data: ReferenceDataFormData) => {
    run(() => (itemId
        ? updateReferenceDataAction({ ...data, id: itemId })
        : createReferenceDataAction(data)), {
      success: itemId ? "Elemento aggiornato" : "Elemento creato",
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
