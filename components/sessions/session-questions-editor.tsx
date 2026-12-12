"use client";

import { ActionBar, WorkSection } from "@/components/work-section";
import type { ReactNode } from "react";
import { useAction } from "@/hooks/use-action";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TextareaField } from "@/components/ui/rhf-inputs";
import {
  generateSessionQuestionsAction,
  saveSessionQuestionsAction,
} from "@/lib/actions/sessions";
import { PREPARATION_ITEM_ORIGIN_LABEL } from "@/lib/presentation/session";
import {
  saveSessionQuestionsSchema,
  type SaveSessionQuestionsInput,
} from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "@/components/ui/toast";
import type { z } from "zod";

type Item = {
  id: string;
  text: string;
  origin: string;
  sourceRef: string | null;
};

/** Personalized questions of the session: generated from the CV, edited, saved. */
export function SessionQuestionsEditor({
  sessionId,
  items,
  editable,
  title,
  shared,
}: {
  sessionId: string;
  items: Item[];
  editable: boolean;
  title: string;
  shared: ReactNode;
}) {
  const router = useRouter();
  const { run, isPending } = useAction();
  const form = useForm<
    z.input<typeof saveSessionQuestionsSchema>,
    unknown,
    SaveSessionQuestionsInput
  >({
    resolver: zodResolver(saveSessionQuestionsSchema),
    values: {
      sessionId,
      questions: items.map((item) => ({
        text: item.text,
        origin: item.origin as "cv" | "resume_gap" | "manual",
        sourceRef: item.sourceRef ?? undefined,
      })),
    },
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "questions",
    keyName: "fieldKey",
  });

  const generate = () => {
    run(() => generateSessionQuestionsAction({ sessionId }), {
      onSuccess: (result) => {
        form.setValue(
          "questions",
          result.questions.map((question) => ({
            text: question.text,
            origin: question.origin,
            sourceRef: question.sourceRef,
          })),
          { shouldDirty: true },
        );
        toast.success("Proposta generata: correggila e salva");
      },
    });
  };

  const save = form.handleSubmit((values) => {
    run(() => saveSessionQuestionsAction(values), {
      success: "Domande personalizzate salvate",
      onSuccess: () => {
        form.reset(values);
        router.refresh();
      },
    });
  });

  return (
    <form onSubmit={save} className="flex flex-col gap-3" noValidate>
      <div className="grid items-start gap-4 @5xl/page:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        {shared}
        <WorkSection
          title={title}
          tone={editable ? "active" : "plain"}
          description={
            editable
              ? "Personalizza le domande dal CV. Puoi modificarle fino all’avvio della sessione."
              : "Domande fissate all’avvio della sessione."
          }
        >
          {fields.length === 0 && (
            <p className="text-muted-foreground">
              Nessuna domanda personalizzata.
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {fields.map((field, index) => (
              <li
                key={field.fieldKey}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 @2xl/page:grid-cols-[auto_minmax(0,1fr)_auto]"
              >
                <Badge variant="outline" className="mt-2 shrink-0">
                  {
                    PREPARATION_ITEM_ORIGIN_LABEL[
                      (field.origin ?? "manual") as
                        | "manual"
                        | "cv"
                        | "resume_gap"
                    ]
                  }
                </Badge>
                {editable ? (
                  <div className="min-w-0 @max-2xl/page:order-last @max-2xl/page:col-span-2">
                    <TextareaField
                      control={form.control}
                      name={`questions.${index}.text`}
                      label={`Domanda ${index + 1}`}
                      maxLength={500}
                    />
                  </div>
                ) : (
                  <p className="pt-2 text-sm col-span-2">{field.text}</p>
                )}
                {editable && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Rimuovi domanda ${index + 1}`}
                    onClick={() => remove(index)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </li>
            ))}
          </ul>

          {editable && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={generate}
                disabled={isPending}
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Sparkles className="size-4" />
                )}
                Genera dal CV
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  append({ text: "", origin: "manual", sourceRef: undefined })
                }
              >
                <Plus className="size-4" />
                Aggiungi domanda
              </Button>
            </div>
          )}
        </WorkSection>
      </div>
      {editable && (
        <ActionBar
          hint={
            form.formState.isDirty ? (
              <strong className="text-warning">Modifiche non salvate</strong>
            ) : (
              "Quando hai finito, usa «Inizia la sessione» in alto."
            )
          }
        >
          <Button type="submit" disabled={isPending || !form.formState.isDirty}>
            Salva domande
          </Button>
        </ActionBar>
      )}
    </form>
  );
}
