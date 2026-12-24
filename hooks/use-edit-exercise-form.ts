"use client";

import { upsertExerciseAction } from "@/lib/actions/exercises";
import { ExerciseForEdit } from "@/lib/data/exercises";
import {
  FlexibleQuestion,
  exerciseEditorSchema,
  QuestionType,
  type ExerciseEditorData,
} from "@/lib/schemas";
import { useAction } from "@/hooks/use-action";
import { generateId } from "@/lib/utils/exercise-form-utils";
import { zodResolver } from "@hookform/resolvers/zod";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "@/components/ui/toast";

export type EditExerciseFormData = ExerciseEditorData;

type UseEditExerciseFormProps = {
  exercise: ExerciseForEdit;
  position: {
    id: string;
    title: string;
    experienceLevel: string;
    skills: readonly string[];
  };
  mode?: "edit" | "create";
  /** The phase the new exercise belongs to (create mode only) */
  positionPhaseId?: string;
  onSaveSuccess?: (result?: SaveExerciseResult) => void;
};

export type SaveExerciseResult = { id: string };

export const useEditExerciseForm = ({
  exercise,
  position,
  mode = "edit",
  positionPhaseId,
  onSaveSuccess,
}: UseEditExerciseFormProps) => {
  const isCreateMode = mode === "create";
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "success" | "error"
  >("idle");

  // Track section-specific save status
  const [sectionSaveStatus, setSectionSaveStatus] = useState<{
    settings: "idle" | "saving" | "success" | "error";
    questions: Record<string, "idle" | "saving" | "success" | "error">;
  }>({
    settings: "idle",
    questions: {},
  });

  const { run, isPending } = useAction();

  const pathname = usePathname();

  const initialValues = useMemo(
    () => ({
      title: exercise.title,
      positionId: position.id,
      timeLimit: exercise.timeLimit,
      questions: exercise.questions,
    }),
    [position.id, exercise.questions, exercise.timeLimit, exercise.title],
  );

  const form = useForm<EditExerciseFormData>({
    resolver: zodResolver(exerciseEditorSchema),
    defaultValues: initialValues,
  });

  const { fields, append, prepend, remove, update, replace } = useFieldArray({
    control: form.control,
    name: "questions",
  });

  // Reset form on entry to ensure clean state
  useEffect(() => {
    form.reset(initialValues);
  }, [form, initialValues, pathname]);

  const createEmptyQuestion = (type: QuestionType): FlexibleQuestion => {
    const base = {
      id: generateId(),
      type,
      question: "",
      keywords: [],
      explanation: "",
    };

    switch (type) {
      case "multiple_choice":
        return {
          ...base,
          options: ["Opzione 1", "Opzione 2", "Opzione 3", "Opzione 4"],
          correctAnswer: 0,
        };
      case "open_question":
        return {
          ...base,
          sampleAnswer: "Risposta di esempio da fornire",
          sampleSolution: "",
          codeSnippet: "",
        };
      case "code_snippet":
        return {
          ...base,
          codeSnippet: "// TODO: add code",
          sampleSolution: "// TODO: add solution",
          language: "javascript",
        };
      case "behavioral_scenario":
        return {
          ...base,
          sampleAnswer: "Risposta di esempio da fornire",
        };
      case "codebase":
        return {
          ...base,
          repositoryUrl: "",
          archiveUrl: undefined,
          archiveName: undefined,
          archiveSize: undefined,
          timeLimit: null,
        };
      default:
        return base;
    }
  };

  const addBlankQuestion = (type: QuestionType) => {
    if (
      type === "codebase" &&
      form.getValues("questions").some((q) => q.type === "codebase")
    ) {
      toast.error(
        "Un esercizio può contenere al massimo una domanda Codebase",
      );
      return;
    }
    const created = createEmptyQuestion(type);
    if (type === "codebase") {
      append(created);
    } else {
      prepend(created);
    }
  };

  const save = (data: EditExerciseFormData) =>
    upsertExerciseAction({
      title: data.title,
      timeLimit: data.timeLimit,
      questions: data.questions,
      ...(isCreateMode
        ? {
            positionId: data.positionId ?? position.id,
            ...(positionPhaseId ? { positionPhaseId } : {}),
          }
        : { exerciseId: exercise.id }),
    });

  const handleSave = (data: EditExerciseFormData) => {
    setSaveStatus("saving");

    run(() => save(data), {
      success: "Esercizio salvato con successo",
      error: "Errore durante il salvataggio dell'esercizio",
      onSuccess: (result) => {
        setSaveStatus("success");
        // Reset form dirty state after successful save
        form.reset(data);
        setTimeout(() => setSaveStatus("idle"), 2000);
        onSaveSuccess?.(result);
      },
      onError: (message) => {
        setSaveStatus("error");
        toast.error("Errore salvataggio", { description: message });
        setTimeout(() => setSaveStatus("idle"), 3000);
      },
    });
  };

  // Check if settings section has changes
  const hasSettingsChanges = () => {
    const currentValues = form.getValues();
    return (
      currentValues.title !== exercise.title ||
      currentValues.timeLimit !== exercise.timeLimit
    );
  };

  // Check if a specific question has changes
  const hasQuestionChanges = useCallback(
    (index: number) => {
      const currentQuestion = form.getValues(`questions.${index}`);
      const originalQuestion = exercise.questions[index];

      if (!originalQuestion) return true; // New question
      if (!currentQuestion) return false; // Question was removed

      // Deep comparison excluding dynamic fields
      const normalizeQuestion = (q: typeof currentQuestion) => ({
        question: q.question,
        type: q.type,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        explanation: q.explanation || "",
        language: q.language || "",
        codeSnippet: q.codeSnippet || "",
        sampleSolution: q.sampleSolution || "",
        sampleAnswer: q.sampleAnswer || "",
        repositoryUrl: q.repositoryUrl || "",
        archiveUrl: q.archiveUrl || "",
        archiveName: q.archiveName || "",
        archiveSize: q.archiveSize ?? null,
        timeLimit: q.timeLimit ?? null,
        keywords: q.keywords || [],
      });

      const currentNormalized = normalizeQuestion(currentQuestion);
      const originalNormalized = normalizeQuestion(originalQuestion);

      return (
        JSON.stringify(currentNormalized) !== JSON.stringify(originalNormalized)
      );
    },
    [form, exercise.questions],
  );

  // Save a specific question
  const handleSaveQuestion = (index: number, data: EditExerciseFormData) => {
    const questionId = fields[index]?.id || `question-${index}`;
    setSectionSaveStatus((prev) => ({
      ...prev,
      questions: { ...prev.questions, [questionId]: "saving" },
    }));

    const setQuestionStatus = (status: "idle" | "success" | "error") =>
      setSectionSaveStatus((prev) => ({
        ...prev,
        questions: { ...prev.questions, [questionId]: status },
      }));

    run(() => save(data), {
      success: "Domanda salvata con successo",
      onSuccess: () => {
        setQuestionStatus("success");
        // Reset form dirty state after successful save
        form.reset(data);
        setTimeout(() => setQuestionStatus("idle"), 2000);
      },
      onError: (message) => {
        setQuestionStatus("error");
        toast.error("Errore salvataggio domanda", { description: message });
        setTimeout(() => setQuestionStatus("idle"), 3000);
      },
      error: "Errore durante il salvataggio della domanda",
    });
  };

  // Track form dirty state for unsaved changes warning
  const isDirty = form.formState.isDirty;

  // Warn user about unsaved changes when leaving the page
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        // Modern browsers ignore custom messages and show their own
        return "";
      }
    };

    // Handle browser back/forward buttons
    const handlePopState = () => {
      if (isDirty) {
        const confirmed = window.confirm(
          "Hai modifiche non salvate. Sei sicuro di voler abbandonare la pagina?",
        );
        if (!confirmed) {
          // Push current state back to prevent navigation
          window.history.pushState(null, "", window.location.href);
        }
      }
    };

    // Push initial state to enable popstate interception
    if (isDirty) {
      window.history.pushState(null, "", window.location.href);
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isDirty]);

  return {
    form,
    fields,
    append,
    prepend,
    remove,
    update,
    replace,
    handleSave,
    saveStatus,
    generateId,
    addBlankQuestion,
    handleSaveQuestion,
    hasSettingsChanges,
    hasQuestionChanges,
    sectionSaveStatus,
    isPending,
    isDirty,
  };
};
