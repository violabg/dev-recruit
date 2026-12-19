"use client";
import { routes } from "@/lib/routes";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Preset } from "@/lib/data/presets";
import type { QuestionWithMetadata } from "@/lib/data/questions";
import { ExerciseForEdit } from "@/lib/data/exercises";
import { FlexibleQuestion, QuestionType } from "@/lib/schemas";
import { DEFAULT_GENERATION_MODEL } from "@/lib/services/ai/models";
import { cn } from "cn";
import { getSaveButtonContent } from "@/lib/utils/exercise-form-utils";
import { AlertCircle, Settings, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { FormProvider } from "react-hook-form";
import { toast } from "@/components/ui/toast";
import { useAIGeneration } from "../../hooks/use-ai-generation";
import {
  type EditExerciseFormData,
  SaveExerciseResult,
  useEditExerciseForm,
} from "../../hooks/use-edit-exercise-form";
import { useQuestionManagement } from "../../hooks/use-question-management";
import { AIDialogs } from "./ai-dialogs";
import { FavoriteQuestionsDialog } from "./favorite-questions-dialog";
import { PresetGenerationButtons } from "./preset-generation-buttons";
import { QuestionsHeader } from "./questions-header";
import { QuestionsList } from "./questions-list";
import type { GeneratedExercise } from "./exercise-generation-form";
import { ExerciseSettings } from "./exercise-settings";

const _: EditExerciseFormData = {
  title: "string",
  timeLimit: 0,
  questions: [
    {
      type: "code_snippet" as const,
      question: "string",
    },
  ],
};
// to avoid unused type error

type EditExerciseFormProps = {
  exercise: ExerciseForEdit;
  position: {
    id: string;
    title: string;
    experienceLevel: string;
    skills: string[];
  };
  mode?: "edit" | "create";
  /** The phase the new exercise belongs to (create mode only) */
  positionPhaseId?: string;
  /** Optional cancel handler (e.g. closing the dialog on a phase page) */
  onCancel?: () => void;
  onSaveSuccess?: (result?: SaveExerciseResult) => void;
  languageOptions?: React.ReactNode;
  /** Optional tag suggestions (languages, frameworks, tools) for codebase questions */
  skillSuggestions?: string[];
  /** Un-awaited server promise of presets (see getAllPresets) */
  presetsPromise: Promise<Preset[]>;
  /** Un-awaited server promise of favorite questions (see getFavoriteQuestions) */
  favoriteQuestionsPromise: Promise<QuestionWithMetadata[]>;
};

export function EditExerciseForm({
  exercise,
  position,
  mode = "edit",
  positionPhaseId,
  onCancel,
  onSaveSuccess,
  languageOptions,
  skillSuggestions,
  presetsPromise,
  favoriteQuestionsPromise,
}: EditExerciseFormProps) {
  const router = useRouter();

  // Form management
  const {
    form,
    fields,
    append,
    prepend,
    remove,
    update,
    replace,
    handleSave,
    saveStatus,
    addBlankQuestion,
    isDirty,
    hasQuestionChanges,
  } = useEditExerciseForm({ exercise, position, mode, positionPhaseId, onSaveSuccess });

  const handleCancel = async () => {
    if (isDirty) {
      const confirmed = await confirmDialog({
        title: "Modifiche non salvate",
        description:
          "Hai modifiche non salvate. Sei sicuro di voler abbandonare la pagina?",
        confirmLabel: "Abbandona",
        cancelLabel: "Resta sulla pagina",
        destructive: true,
        agentConfirm: "Abbandonare le modifiche non salvate all'esercizio?",
      });
      if (!confirmed) return;
      // Reset form to prevent popstate handler from blocking navigation
      form.reset();
    }
    if (onCancel) {
      onCancel();
      return;
    }
    if (mode === "edit") {
      router.push(routes.exercise(exercise.id));
    } else {
      router.push(routes.exercises());
    }
  };

  // Question management
  const {
    questionTypeFilter,
    setQuestionTypeFilter,
    expandedQuestions,
    setExpandedQuestions,
    filteredQuestions,
    toggleQuestionExpansion,
    expandAllQuestions,
    collapseAllQuestions,
  } = useQuestionManagement({ fields });

  // AI generation state
  const AIGeneration = useAIGeneration({
    form,
    fields,
    position,
    prepend,
    append,
    remove,
    update,
    setExpandedQuestions,
  });

  const {
    aiLoading,
    setRegeneratingQuestionIndex,
    generatingQuestionType,
    setGeneratingQuestionType,
    handleGenerateQuestion,
    handleRegenerateQuestion,
  } = AIGeneration;

  // AI Generation states
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [regenerateDialogOpen, setRegenerateDialogOpen] = useState(false);
  const [fullExerciseDialogOpen, setFullExerciseDialogOpen] = useState(false);
  const [favoritesDialogOpen, setFavoritesDialogOpen] = useState(false);

  const hasCodebase = fields.some((field) => field.type === "codebase");

  // Merge position skills first, then reference-data suggestions (deduped)
  const mergedSkillSuggestions = Array.from(
    new Set([...(position.skills ?? []), ...(skillSuggestions ?? [])]),
  );

  // Handle adding favorite questions
  const handleAddFavoriteQuestions = useCallback(
    (questions: FlexibleQuestion[]) => {
      let codebasePresent = fields.some((field) => field.type === "codebase");
      let skippedCodebase = false;

      // useFieldArray will generate its own 'id' for tracking
      // The question's 'dbId' is preserved for database linking
      questions.forEach((q) => {
        if (q.type === "codebase") {
          if (codebasePresent) {
            skippedCodebase = true;
            return;
          }
          codebasePresent = true;
          append(q);
        } else {
          prepend(q);
        }
      });

      if (skippedCodebase) {
        toast.info(
          "Un esercizio può contenere al massimo una domanda Codebase: le eccedenti non sono state aggiunte.",
        );
      }

      // Expand newly added questions
      setExpandedQuestions((prev) => {
        const newSet = new Set(prev);
        questions.forEach((_, idx) => {
          const field = fields[idx];
          if (field) {
            newSet.add(field.id);
          }
        });
        return newSet;
      });
    },
    [append, prepend, fields, setExpandedQuestions],
  );

  // A generated exercise replaces the editor content as UNSAVED changes: the
  // user reviews it and saves (or cancels) explicitly.
  const handleExerciseGenerated = useCallback(
    (generated: GeneratedExercise) => {
      form.setValue("title", generated.title, { shouldDirty: true });
      form.setValue("timeLimit", generated.timeLimit, { shouldDirty: true });
      replace(generated.questions);
      setExpandedQuestions(new Set());
      toast.success("Esercizio generato", {
        description:
          "Rivedi le domande e premi Salva per confermare. Finché non salvi, nulla viene modificato.",
      });
    },
    [form, replace, setExpandedQuestions],
  );

  // Handle preset generation
  const handleGeneratePreset = async (
    type: QuestionType,
    presetId: string,
    options: Record<string, unknown>,
  ) => {
    // Use enhanced generation if available
    const enhancedOptions = {
      llmModel: DEFAULT_GENERATION_MODEL,
      difficulty: 3,
      ...options,
    };
    await handleGenerateQuestion(
      type,
      enhancedOptions as {
        llmModel: string;
        difficulty?: number;
        instructions?: string;
        focusAreas?: string[];
        distractorComplexity?: "simple" | "moderate" | "complex";
        expectedResponseLength?: "short" | "medium" | "long";
        evaluationCriteria?: string[];
        language?: string;
        bugType?: "syntax" | "logic" | "performance" | "security";
        codeComplexity?: "basic" | "intermediate" | "advanced";
        includeComments?: boolean;
      },
    );
  };

  const handleOpenQuestionGeneration = useCallback(
    (type: QuestionType) => {
      setGeneratingQuestionType(type);
      setAiDialogOpen(true);
    },
    [setGeneratingQuestionType],
  );

  const handleRegenerate = useCallback(
    (index: number) => {
      setRegeneratingQuestionIndex(index);
      setRegenerateDialogOpen(true);
    },
    [setRegeneratingQuestionIndex],
  );

  return (
    <>
      <FormProvider<EditExerciseFormData> {...form}>
        <form
          onSubmit={form.handleSubmit(handleSave)}
          className="flex flex-col gap-6"
          noValidate
        >
          <div className="gap-6 grid grid-cols-1 @5xl/page:grid-cols-12">
            {/* Left Column: Form Content */}
            <div className="flex flex-col gap-6 @5xl/page:col-span-9">
              {/* Exercise Settings */}
              <ExerciseSettings
                form={form}
                onGenerateFullExercise={() => setFullExerciseDialogOpen(true)}
                aiLoading={aiLoading}
              />

              {/* Smart Question Presets */}
              <PresetGenerationButtons
                onGeneratePreset={handleGeneratePreset}
                loading={aiLoading}
                presetsPromise={presetsPromise}
              />

              <div className="flex flex-col gap-6">
                {/* Questions Management */}
                <QuestionsHeader
                  fieldsLength={fields.length}
                  hasCodebase={hasCodebase}
                  questionTypeFilter={questionTypeFilter}
                  setQuestionTypeFilter={setQuestionTypeFilter}
                  expandAllQuestions={expandAllQuestions}
                  collapseAllQuestions={collapseAllQuestions}
                  allExpanded={fields.every((field) =>
                    expandedQuestions.has(field.id),
                  )}
                  onAddQuestion={addBlankQuestion}
                  onOpenFavorites={() => setFavoritesDialogOpen(true)}
                  onGenerateQuestion={handleOpenQuestionGeneration}
                  aiLoading={aiLoading}
                />
                {/* Questions List */}
                <QuestionsList
                  exerciseId={mode === "edit" ? exercise.id : undefined}
                  filteredQuestions={filteredQuestions}
                  fields={fields}
                  expandedQuestions={expandedQuestions}
                  questionTypeFilter={questionTypeFilter}
                  form={form}
                  onToggleExpansion={toggleQuestionExpansion}
                  onRegenerate={handleRegenerate}
                  onRemove={remove}
                  aiLoading={aiLoading}
                  hasQuestionChanges={hasQuestionChanges}
                  languageOptions={languageOptions}
                  skillSuggestions={mergedSkillSuggestions}
                />
              </div>
            </div>

            {/* Right Column: Actions (Sticky) */}
            <div className="flex flex-col gap-6 @5xl/page:col-span-3">
              <Card
                className={cn(
                  "top-6 sticky transition-colors",
                  isDirty &&
                    "border-warning border shadow-lg shadow-warning/10",
                )}
              >
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Settings className="size-5 text-primary" />
                    Azioni
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <div className="flex flex-col gap-3">
                    <Button
                      type="submit"
                      disabled={saveStatus === "saving"}
                      className={cn(
                        "w-full transition-all",
                        saveStatus === "success"
                          ? "bg-success hover:bg-success/90 text-primary-foreground"
                          : saveStatus === "error"
                            ? "bg-destructive hover:bg-destructive/90 text-primary-foreground"
                            : "",
                      )}
                    >
                      {getSaveButtonContent(saveStatus)}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCancel}
                      disabled={saveStatus === "saving"}
                      className="w-full"
                    >
                      <X className="mr-1.5 size-4" />
                      Annulla
                    </Button>
                  </div>

                  {isDirty && (
                    <div className="flex justify-center items-center gap-2 pt-2 border-t font-medium text-warning text-sm animate-pulse">
                      <AlertCircle className="size-4" />
                      Modifiche non salvate
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </form>
      </FormProvider>

      {/* AI Generation Dialogs */}
      <AIDialogs
        aiDialogOpen={aiDialogOpen}
        setAiDialogOpen={setAiDialogOpen}
        generatingQuestionType={generatingQuestionType}
        onGenerateQuestion={handleGenerateQuestion}
        regenerateDialogOpen={regenerateDialogOpen}
        setRegenerateDialogOpen={setRegenerateDialogOpen}
        onRegenerateQuestion={handleRegenerateQuestion}
        fullExerciseDialogOpen={fullExerciseDialogOpen}
        setFullExerciseDialogOpen={setFullExerciseDialogOpen}
        aiLoading={aiLoading}
        languageOptions={languageOptions}
        position={position}
        onExerciseGenerated={handleExerciseGenerated}
      />

      {/* Favorite Questions Dialog */}
      <FavoriteQuestionsDialog
        open={favoritesDialogOpen}
        onOpenChange={setFavoritesDialogOpen}
        onAddQuestions={handleAddFavoriteQuestions}
        favoriteQuestionsPromise={favoriteQuestionsPromise}
        hasCodebase={hasCodebase}
      />
    </>
  );
}
