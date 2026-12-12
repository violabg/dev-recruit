"use client";

import { routes } from "@/lib/routes";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField, SelectField, TextareaField } from "@/components/ui/rhf-inputs";
import {
  createPathTemplateAction,
  updatePathTemplateAction,
} from "@/lib/actions/admin/path-templates";
import { PHASE_TYPE_OPTIONS } from "@/lib/presentation/phase";
import {
  pathTemplateFormSchema,
  type PathTemplateFormData,
} from "@/lib/schemas/path-template";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  SortableHandle,
  SortableItem,
  SortableList,
} from "@/components/ui/sortable-list-parts";
import { ArrowDown, ArrowUp, GripVertical, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";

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
  const { run, isPending } = useAction();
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

  const fieldKeys = fields.map((field) => field.fieldKey);
  const handleReorder = (nextKeys: string[]) => {
    const firstDiff = fieldKeys.findIndex((key, index) => key !== nextKeys[index]);
    if (firstDiff === -1) return;
    let lastDiff = fieldKeys.length - 1;
    while (lastDiff > firstDiff && fieldKeys[lastDiff] === nextKeys[lastDiff]) {
      lastDiff--;
    }
    if (fieldKeys[firstDiff] === nextKeys[lastDiff]) {
      move(firstDiff, lastDiff);
    } else if (fieldKeys[lastDiff] === nextKeys[firstDiff]) {
      move(lastDiff, firstDiff);
    }
  };

  const onSubmit = (values: PathTemplateFormData) => {
    if (template) {
      run(() => updatePathTemplateAction(template.id, values), {
        success: "Modello aggiornato",
      });
      return;
    }

    run(() => createPathTemplateAction(values), {
      success: "Modello creato",
      onSuccess: ({ templateId }) =>
        router.push(routes.admin.pathTemplate(templateId)),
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
            <SortableList
              value={fieldKeys}
              onValueChange={handleReorder}
              disabled={isPending}
              className="flex flex-col gap-3"
            >
              {({ order }) =>
                order.map((key) => {
                  const index = fields.findIndex((f) => f.fieldKey === key);
                  const field = index !== -1 ? fields[index] : undefined;
                  if (!field) return null;
                  return (
                    <SortableItem
                      key={field.fieldKey}
                      value={field.fieldKey}
                      className="flex flex-col @3xl/page:flex-row @3xl/page:items-end gap-3 p-3 border rounded-lg bg-card data-dragging:relative data-dragging:z-10 data-dragging:shadow-md data-moving:ring-2 data-moving:ring-ring data-dragging:[translate:var(--drag-x,0)_var(--drag-y,0)]"
                    >
                      <SortableHandle
                        value={field.fieldKey}
                        aria-label={`Riordina fase ${index + 1}`}
                        className="inline-flex size-9 shrink-0 items-center justify-center self-start @3xl/page:self-end rounded-md text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-moving:bg-accent data-moving:text-accent-foreground"
                      >
                        <GripVertical className="size-4" aria-hidden="true" />
                      </SortableHandle>
                      <div className="flex-1">
                        <InputField
                          control={form.control}
                          name={`phases.${index}.name`}
                          label="Nome della fase"
                          disabled={isPending}
                          required
                        />
                      </div>
                      <div className="@3xl/page:w-48">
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
                    </SortableItem>
                  );
                })
              }
            </SortableList>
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
