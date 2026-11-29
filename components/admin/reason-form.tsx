"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SwitchField } from "@/components/ui/rhf-inputs";
import {
  createReasonAction,
  updateReasonAction,
} from "@/lib/actions/admin/reasons";
import { reasonFormSchema, type ReasonFormData } from "@/lib/schemas/reason";
import { errorMessage, GENERIC_ERROR } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

/** Label, position in the list and active flag of a reason. */
export function ReasonForm({
  reason,
}: {
  reason?: ReasonFormData & { id: string };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const form = useForm<ReasonFormData>({
    resolver: zodResolver(reasonFormSchema),
    values: {
      label: reason?.label ?? "",
      order: reason?.order ?? 0,
      isActive: reason?.isActive ?? true,
    },
  });

  const onSubmit = (values: ReasonFormData) => {
    startTransition(async () => {
      try {
        if (reason) {
          const result = await updateReasonAction(reason.id, values);

          if (!result.success) {
            toast.error(errorMessage(result.error));
            return;
          }

          toast.success("Motivo aggiornato");
          return;
        }

        const result = await createReasonAction(values);
        if (!result.success) {
          toast.error(errorMessage(result.error));
          return;
        }

        toast.success("Motivo creato");
        router.push(`/admin/reasons/${result.reasonId}` as never);
      } catch {
        toast.error(GENERIC_ERROR);
      }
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
