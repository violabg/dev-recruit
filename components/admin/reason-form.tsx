"use client";

import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SwitchField } from "@/components/ui/rhf-inputs";
import {
  createReasonAction,
  updateReasonAction,
} from "@/lib/actions/admin/reasons";
import { reasonFormSchema, type ReasonFormData } from "@/lib/schemas/reason";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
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
      onSuccess: ({ reasonId }) =>
        router.push(routes.admin.reason(reasonId)),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Motivo</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
          noValidate
        >
          <InputField
            control={form.control}
            name="label"
            label="Motivo"
            disabled={isPending}
            required
          />
          <InputField
            control={form.control}
            name="order"
            label="Ordine"
            type="number"
            min={0}
            disabled={isPending}
            onChange={(event) =>
              form.setValue("order", event.currentTarget.valueAsNumber, {
                shouldDirty: true,
              })
            }
          />
          <SwitchField
            control={form.control}
            name="isActive"
            label="Attivo"
            description="Un motivo non attivo non è offerto in un nuovo stop"
            disabled={isPending}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="size-4 animate-spin" />}
              Salva
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
