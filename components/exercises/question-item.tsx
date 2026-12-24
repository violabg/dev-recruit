"use client";
import { useAction } from "@/hooks/use-action";
import {
  BehavioralScenarioForm,
  CodebaseForm,
  CodeSnippetForm,
  MultipleChoiceForm,
  OpenQuestionForm,
} from "@/components/exercises/question-types";
import {
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DeleteWithConfirm } from "@/components/ui/delete-with-confirm";
import { InputField } from "@/components/ui/rhf-inputs";
import { Toggle, ToggleIcon } from "@/components/ui/toggle";
import { Toolbar, ToolbarButton } from "@/components/ui/toolbar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  deleteQuestionFromExerciseAction,
  toggleQuestionFavoriteAction,
} from "@/lib/actions/questions";
import { CodeSnippetQuestion, questionSchemas } from "@/lib/schemas";
import { cn } from "cn";
import { getQuestionTypeLabel } from "@/lib/utils/exercise-form-utils";
import { ChevronDown, Heart, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { UseFormReturn } from "react-hook-form";
import { toast } from "@/components/ui/toast";
import * as z from "zod";
import { EditExerciseFormData } from "../../hooks/use-edit-exercise-form";

type Question = z.infer<typeof questionSchemas.flexible>;

type QuestionItemProps = {
  exerciseId?: string;
  field: Question & { id: string }; // Note: 'id' is from useFieldArray, 'dbId' is the database ID
  /** Same on the server and in the browser, unlike field.id */
  accordionValue: string;
  actualIndex: number;
  isExpanded: boolean;
  form: UseFormReturn<EditExerciseFormData>;
  onRegenerate: (index: number) => void;
  onRemove: (index: number) => void;
  aiLoading: boolean;
  hasQuestionChanges: boolean;
  languageOptions?: React.ReactNode;
  skillSuggestions?: readonly string[];
};

export const QuestionItem = ({
  exerciseId,
  field,
  accordionValue,
  actualIndex,
  isExpanded,
  form,
  onRegenerate,
  onRemove,
  aiLoading,
  hasQuestionChanges,
  languageOptions,
  skillSuggestions,
}: QuestionItemProps) => {
  // Track local optimistic update state for favorite toggle
  // null means use the field value, boolean means we have a pending/optimistic update
  const [localFavoriteOverride, setLocalFavoriteOverride] = useState<
    boolean | null
  >(null);
  const { run, isPending } = useAction();

  // Use local override if set, otherwise use field value
  const isFavorite = localFavoriteOverride ?? field.isFavorite ?? false;

  // Check if this question has a database ID (is linked to Question entity)
  // 'dbId' is the Prisma database ID, separate from useFieldArray's 'id'
  const hasDbId = !!field.dbId;

  const handleToggleFavorite = () => {
    if (!hasDbId) {
      toast.error(
        "Salva prima l'esercizio per poter aggiungere la domanda ai preferiti",
      );
      return;
    }

    run(() => toggleQuestionFavoriteAction(field.dbId!), {
      success: ({ isFavorite }) =>
        isFavorite
          ? "Domanda aggiunta ai preferiti"
          : "Domanda rimossa dai preferiti",
      // Local override for optimistic UI update
      onSuccess: ({ isFavorite }) => setLocalFavoriteOverride(isFavorite),
    });
  };

  return (
    <AccordionItem
      value={accordionValue}
      render={
        <Card
          className={cn(
            "relative pt-0 overflow-hidden transition-all duration-200",
            isExpanded ? "shadow-md" : "shadow-sm",
            hasQuestionChanges
              ? "border-warning border shadow-lg shadow-warning/15"
              : cn(
                  "border border-transparent hover:border-primary/50",
                  isExpanded && "border-primary/20",
                ),
          )}
        />
      }
    >
      <CardHeader
        className={cn(
          "gap-0 pt-4 [.border-b]:pb-4 transition-colors",
          isExpanded ? "bg-primary/10 border-b" : "bg-muted/10",
        )}
      >
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <span className="font-medium text-foreground text-md">
                Domanda {actualIndex + 1}
              </span>
              {hasQuestionChanges && (
                <span className="font-medium text-[10px] text-warning animate-pulse">
                  Modifiche non salvate
                </span>
              )}
            </div>
            <Badge variant="secondary" className="font-normal text-xs">
              {getQuestionTypeLabel(field.type)}
            </Badge>
            {field.type === "codebase" && (
              <Badge variant="outline" className="font-normal text-xs">
                Fase 2 · al termine
              </Badge>
            )}
          </div>
          <Toolbar aria-label={`Azioni domanda ${actualIndex + 1}`}>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Toggle
                    variant="ghost"
                    size="icon"
                    className="size-8 data-pressed:text-destructive"
                    pressed={isFavorite}
                    onPressedChange={handleToggleFavorite}
                    disabled={isPending || !hasDbId}
                    aria-label={
                      hasDbId
                        ? `Preferito domanda ${actualIndex + 1}`
                        : `Salva l'esercizio per aggiungere la domanda ${actualIndex + 1} ai preferiti`
                    }
                  />
                }
              >
                <ToggleIcon>
                  <Heart
                    className={cn(
                      "size-4 transition-colors",
                      isFavorite
                        ? "fill-destructive text-destructive"
                        : "text-muted-foreground",
                    )}
                  />
                </ToggleIcon>
              </TooltipTrigger>
              <TooltipContent>
                {!hasDbId
                  ? "Salva l'esercizio per abilitare i preferiti"
                  : isFavorite
                    ? "Rimuovi dai preferiti"
                    : "Aggiungi ai preferiti"}
              </TooltipContent>
            </Tooltip>

            {field.type !== "codebase" && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <ToolbarButton
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="w-8 h-8"
                          aria-label={`Rigenera domanda ${actualIndex + 1} con AI`}
                          onClick={() => onRegenerate(actualIndex)}
                          disabled={aiLoading}
                        />
                      }
                    />
                  }
                >
                  <Sparkles className="size-4 text-primary" />
                </TooltipTrigger>
                <TooltipContent>Rigenera domanda con AI</TooltipContent>
              </Tooltip>
            )}

            {exerciseId && hasDbId ? (
              <DeleteWithConfirm
                deleteAction={async () => {
                  const result = await deleteQuestionFromExerciseAction(
                    exerciseId,
                    field.dbId!,
                  );
                  if (result.success) {
                    onRemove(actualIndex);
                    setTimeout(() => {
                      const currentValues = form.getValues();
                      form.reset(currentValues);
                    }, 0);
                  }
                  return result;
                }}
                title="Elimina domanda"
                description={
                  isFavorite
                    ? "Questa domanda è nei preferiti. Verrà rimossa dall'esercizio ma rimarrà disponibile nei preferiti."
                    : "Questa azione non può essere annullata. La domanda verrà eliminata permanentemente."
                }
                label={`Elimina domanda ${actualIndex + 1}`}
                iconOnly
                variant="ghost"
                successMessage={
                  isFavorite ? "Domanda rimossa dall'esercizio" : "Domanda eliminata"
                }
              />
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <ToolbarButton
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="w-8 h-8 text-muted-foreground hover:text-destructive"
                          aria-label={`Rimuovi domanda ${actualIndex + 1}`}
                          onClick={() => onRemove(actualIndex)}
                        />
                      }
                    />
                  }
                >
                  <Trash2 className="size-4" />
                </TooltipTrigger>
                <TooltipContent>Rimuovi domanda</TooltipContent>
              </Tooltip>
            )}

            <AccordionHeader className="inline-flex">
              <AccordionTrigger
                aria-label={
                  isExpanded
                    ? `Comprimi domanda ${actualIndex + 1}`
                    : `Espandi domanda ${actualIndex + 1}`
                }
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="group/expand w-8 h-8"
                  />
                }
              >
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 transition-transform group-data-open/expand:rotate-180"
                />
              </AccordionTrigger>
            </AccordionHeader>
          </Toolbar>
        </div>
        {!isExpanded && field.question && (
          <p className="mt-2 pl-1 border-muted border-l-2 text-muted-foreground text-sm line-clamp-2">
            {field.question}
          </p>
        )}
      </CardHeader>

      <AccordionPanel>
        <CardContent className="pt-0 pb-4">
          <div className="flex flex-col gap-6">
            <div className="bg-muted/30 p-4 border border-border/50 rounded-lg">
              <InputField
                control={form.control}
                name={`questions.${actualIndex}.question`}
                label={
                  field.type === "codebase"
                    ? "Titolo / consegna breve"
                    : "Testo della domanda"
                }
                placeholder={
                  field.type === "codebase"
                    ? "es. Refactoring del servizio ordini in TypeScript"
                    : "Inserisci il testo della domanda"
                }
                required
                maxLength={500}
              />
            </div>

            <div className="pl-1">
              {field.type === "multiple_choice" && (
                <MultipleChoiceForm index={actualIndex} />
              )}
              {field.type === "open_question" && (
                <OpenQuestionForm index={actualIndex} />
              )}
              {field.type === "behavioral_scenario" && (
                <BehavioralScenarioForm index={actualIndex} />
              )}
              {field.type === "code_snippet" && (
                <CodeSnippetForm
                  index={actualIndex}
                  field={field as CodeSnippetQuestion}
                  languageOptions={languageOptions}
                />
              )}
              {field.type === "codebase" && (
                <CodebaseForm
                  index={actualIndex}
                  skillSuggestions={skillSuggestions}
                />
              )}
            </div>
          </div>
        </CardContent>
      </AccordionPanel>
    </AccordionItem>
  );
};
