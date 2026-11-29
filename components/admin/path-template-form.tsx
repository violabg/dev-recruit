"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import {
  createPathTemplateAction,
  updatePathTemplateAction,
} from "@/lib/actions/admin/path-templates";
import { PHASE_TYPE_OPTIONS } from "@/components/positions/phase-presentation";
import {
  pathTemplateFormSchema,
  type PathTemplateFormData,
} from "@/lib/schemas/path-template";
import { errorMessage, GENERIC_ERROR } from "@/lib/utils/action-result";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";

/**
 * Name, description and the ordered phases of a path template. The template
 * is copied into a position: editing it never touches a position's phases.
 */
export function PathTemplateForm({
  template,
}: {
  template?: {
    id: string;
    name: string;
    description: string | null;
    phases: { name: string; type: PathTemplateFormData["phases"][number]["type"] }[];
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isEdit = Boolean(template);

  const form = useForm<PathTemplateFormData>({
    resolver: zodResolver(pathTemplateFormSchema),
    values: {
      name: template?.name ?? "",
      description: template?.description ?? "",
      phases: template?.phases.length
        ? template.phases.map((phase) => ({
            name: phase.name,
            type: phase.type,
          }))
        : [{ name: "", type: "screening" }],
    },
  });

  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: "phases",
    keyName: "fieldKey",
  });

  const onSubmit = (values: PathTemplateFormData) => {
    startTransition(async () => {
      try {
        if (template) {
          const result = await updatePathTemplateAction(template.id, values);

          if (!result.success) {
            toast.error(errorMessage(result.error));
            return;
          }

          toast.success("Modello aggiornato");
          return;
        }

        const result = await createPathTemplateAction(values);
        if (!result.success) {
          toast.error(errorMessage(result.error));
          return;
        }

        toast.success("Modello creato");
        router.push(`/admin/path-templates/${result.templateId}` as never);
      } catch {
        toast.error(GENERIC_ERROR);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Modello di percorso</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-4"
          noValidate
        >
          <InputField
            control={form.control}
            name="name"
            label="Nome"
            disabled={isPending}
            required
          />
          <TextareaField
            control={form.control}
            name="description"
            label="Descrizione"
            disabled={isPending}
          />

          <div className="flex flex-col gap-3">
            <span className="font-bold text-sm">Fasi</span>
            {fields.map((field, index) => (
              <div
                key={field.fieldKey}
                className="flex flex-col md:flex-row md:items-end gap-3 p-3 border rounded-lg"
              >
                <div className="flex-1">
                  <InputField
                    control={form.control}
                    name={`phases.${index}.name`}
                    label="Nome della fase"
                    disabled={isPending}
                    required
                  />
                </div>
                <div className="md:w-48">
                  <SelectField
                    control={form.control}
                    name={`phases.${index}.type`}
                    label="Tipo"
                    options={PHASE_TYPE_OPTIONS}
                    triggerProps={{ disabled: isPending }}
                    required
                  />
                </div>
                <div className="flex flex-wrap gap-2 pb-0.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending || index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp className="size-4" />
                    Su
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending || index === fields.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown className="size-4" />
                    Giù
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending || fields.length === 1}
                    onClick={() => remove(index)}
                  >
                    <Trash2 className="size-4" />
                    Rimuovi
                  </Button>
                </div>
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={() => append({ name: "", type: "screening" })}
              >
                <Plus className="mr-1 size-4" />
                Aggiungi fase
              </Button>
            </div>
          </div>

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
