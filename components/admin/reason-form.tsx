"use client";

import { AdminFormCard } from "@/components/admin/admin-form-card";
import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import {
  InputField,
  NumberField,
  SwitchField,
} from "@/components/ui/rhf-inputs";
import {
  createReasonAction,
  updateReasonAction,
} from "@/lib/actions/admin/reasons";
import { reasonFormSchema, type ReasonFormData } from "@/lib/schemas/reason";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";

/** Label, position in the list and active flag of a reason. */
export function ReasonForm({
  reason,
}: {
  reason?: ReasonFormData & { id: string };
}) {
  const router = useRouter();
  const { run, isPending } = useAction();

  const form = useForm<ReasonFormData>({
    resolver: zodResolver(reasonFormSchema),
    values: {
      label: reason?.label ?? "",
      order: reason?.order ?? 0,
      isActive: reason?.isActive ?? true,
    },
  });

  const onSubmit = (values: ReasonFormData) => {
    if (reason) {
      run(() => updateReasonAction(reason.id, values), {
        success: "Motivo aggiornato",
      });
      return;
    }

    run(() => createReasonAction(values), {
      success: "Motivo creato",
      onSuccess: ({ reasonId }) => router.push(routes.admin.reason(reasonId)),
    });
  };

  return (
    <AdminFormCard
      title="Motivo"
      onSubmit={form.handleSubmit(onSubmit)}
      isPending={isPending}
    >
      <InputField
        control={form.control}
        name="label"
        label="Motivo"
        disabled={isPending}
        required
      />
      <NumberField
        control={form.control}
        name="order"
        label="Ordine"
        min={0}
        disabled={isPending}
      />
      <SwitchField
        control={form.control}
        name="isActive"
        label="Attivo"
        description="Un motivo non attivo non è offerto in un nuovo stop"
        disabled={isPending}
      />
    </AdminFormCard>
  );
}
