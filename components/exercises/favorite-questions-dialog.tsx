"use client";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Listbox,
  ListboxItem,
  ListboxItemIndicator,
} from "@/components/ui/listbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { QuestionWithMetadata } from "@/lib/data/questions";
import { FlexibleQuestion, QuestionType } from "@/lib/schemas";
import {
  getQuestionTypeLabel,
  questionTypes,
} from "@/lib/utils/exercise-form-utils";
import { Clock, FileArchive, GitBranch, Heart, Search } from "lucide-react";
import { Suspense, use, useMemo, useState } from "react";

type FavoriteQuestionsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddQuestions: (questions: FlexibleQuestion[]) => void;
  /** Favorite questions read on the server; resolved with `use()` below */
  favoriteQuestionsPromise: Promise<QuestionWithMetadata[]>;
  /** Whether the exercise already contains a codebase question */
  hasCodebase?: boolean;
};

// Convert database entity to FlexibleQuestion format for the form
const convertToFlexibleQuestion = (
  question: QuestionWithMetadata,
): FlexibleQuestion => {
  return {
    dbId: question.id, // Database ID for linking
    type: question.type as QuestionType,
    question: question.question,
    keywords: [...question.keywords],
    explanation: question.explanation ?? undefined,
    options: question.options.length > 0 ? [...question.options] : undefined,
    correctAnswer: question.correctAnswer ?? undefined,
    sampleAnswer: question.sampleAnswer ?? undefined,
    codeSnippet: question.codeSnippet ?? undefined,
    sampleSolution: question.sampleSolution ?? undefined,
    language: question.language ?? undefined,
    repositoryUrl: question.repositoryUrl ?? undefined,
    archiveUrl: question.archiveUrl ?? undefined,
    archiveName: question.archiveName ?? undefined,
    archiveSize: question.archiveSize ?? undefined,
    timeLimit: question.timeLimit ?? undefined,
    isFavorite: true, // Mark as favorite since it comes from favorites
  };
};

export function FavoriteQuestionsDialog({
  open,
  onOpenChange,
  onAddQuestions,
  favoriteQuestionsPromise,
  hasCodebase = false,
}: FavoriteQuestionsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex flex-col sm:max-w-2xl max-h-[80vh] overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Heart className="fill-destructive w-5 h-5 text-destructive" />
            Domande Preferite
          </DialogTitle>
          <DialogDescription>
            Seleziona le domande preferite da aggiungere all&apos;esercizio
          </DialogDescription>
        </DialogHeader>

        <Suspense
          fallback={
            <div className="flex flex-col gap-2 p-2">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          }
        >
          <FavoriteQuestionsContent
            favoriteQuestionsPromise={favoriteQuestionsPromise}
            onAddQuestions={onAddQuestions}
            onOpenChange={onOpenChange}
            hasCodebase={hasCodebase}
          />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}

type FavoriteQuestionsContentProps = {
  favoriteQuestionsPromise: Promise<QuestionWithMetadata[]>;
  onAddQuestions: (questions: FlexibleQuestion[]) => void;
  onOpenChange: (open: boolean) => void;
  hasCodebase: boolean;
};

function FavoriteQuestionsContent({
  favoriteQuestionsPromise,
  onAddQuestions,
  onOpenChange,
  hasCodebase,
}: FavoriteQuestionsContentProps) {
  const questions = use(favoriteQuestionsPromise);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string | null>("all");
  const [tagFilter, setTagFilter] = useState<string | null>("all");

  const tagItems = useMemo(() => {
    const tags = new Map<string, string>();
    for (const q of questions) {
      for (const keyword of q.keywords) {
        const trimmed = keyword.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (!tags.has(key)) tags.set(key, trimmed);
      }
    }
    const sorted = [...tags.values()].sort((a, b) => a.localeCompare(b, "it"));
    return [
      { value: "all", label: "Tutti i tag" },
      ...sorted.map((tag) => ({ value: tag.toLowerCase(), label: tag })),
    ];
  }, [questions]);

  // Filter questions based on search, type, and tag
  const filteredQuestions = questions.filter((q) => {
    const matchesSearch =
      searchQuery === "" ||
      q.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.keywords.some((k) =>
        k.toLowerCase().includes(searchQuery.toLowerCase()),
      );
    const matchesType = typeFilter === "all" || q.type === typeFilter;
    const matchesTag =
      tagFilter === "all" ||
      !tagFilter ||
      q.keywords.some((k) => k.trim().toLowerCase() === tagFilter);
    return matchesSearch && matchesType && matchesTag;
  });

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedHasCodebase = questions.some(
    (q) => selectedSet.has(q.id) && q.type === "codebase",
  );

  const isDisabledQuestion = (q: QuestionWithMetadata) => {
    if (q.type !== "codebase") return false;
    if (selectedSet.has(q.id)) return false;
    return hasCodebase || selectedHasCodebase;
  };

  const handleSelectionChange = (next: string[]) => {
    let addedCodebase = hasCodebase;
    const allowed: string[] = [];
    for (const id of next) {
      const q = questions.find((item) => item.id === id);
      if (!q) continue;
      if (q.type === "codebase") {
        if (addedCodebase) continue;
        addedCodebase = true;
      }
      allowed.push(id);
    }
    setSelectedIds(allowed);
  };

  const selectableFiltered = filteredQuestions.filter(
    (q) => !hasCodebase || q.type !== "codebase",
  );

  const toggleAll = () => {
    if (selectedIds.length > 0 && selectedIds.length >= selectableFiltered.length) {
      setSelectedIds([]);
    } else {
      const next: string[] = [];
      let addedCodebase = hasCodebase;
      for (const q of selectableFiltered) {
        if (q.type === "codebase") {
          if (addedCodebase) continue;
          addedCodebase = true;
        }
        next.push(q.id);
      }
      setSelectedIds(next);
    }
  };

  const handleAddQuestions = () => {
    const selectedQuestions = questions.filter((q) => selectedSet.has(q.id));
    const flexibleQuestions = selectedQuestions.map((q) =>
      convertToFlexibleQuestion(q),
    );
    onAddQuestions(flexibleQuestions);
    onOpenChange(false);
    setSelectedIds([]);
  };

  return (
    <>
      {/* Filters */}
      <div className="flex flex-wrap gap-2 py-2">
        <div className="relative flex-1 min-w-44">
          <Search className="top-1/2 left-3 absolute size-4 text-muted-foreground -translate-y-1/2 transform" />
          <Input
            aria-label="Cerca domande preferite"
            placeholder="Cerca domande o tag..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          items={[...questionTypes]}
          value={typeFilter}
          onValueChange={setTypeFilter}
        >
          <SelectTrigger
            aria-label="Filtra domande preferite per tipo"
            className="w-[170px]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {questionTypes.map((type) => (
              <SelectItem key={type.value} value={type.value}>
                {type.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {tagItems.length > 1 && (
          <Select
            items={tagItems}
            value={tagFilter}
            onValueChange={setTagFilter}
          >
            <SelectTrigger
              aria-label="Filtra domande preferite per tag"
              className="w-[160px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tagItems.map((tag) => (
                <SelectItem key={tag.value} value={tag.value}>
                  {tag.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Questions List */}
      <div className="flex flex-1 flex-col gap-2 pr-2 min-h-0 overflow-y-auto">
        {filteredQuestions.length === 0 ? (
          <div className="py-8 text-muted-foreground text-center">
            {questions.length === 0
              ? "Nessuna domanda preferita. Salva le domande come preferite usando il pulsante cuore."
              : "Nessuna domanda corrisponde ai filtri."}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 py-2 border-b">
              <Checkbox
                id="select-all"
                checked={
                  selectedIds.length === filteredQuestions.length &&
                  filteredQuestions.length > 0
                }
                onCheckedChange={toggleAll}
              />
              <label
                htmlFor="select-all"
                className="font-medium text-sm cursor-pointer"
              >
                Seleziona tutto ({filteredQuestions.length})
              </label>
            </div>

            <Listbox
              multiple
              aria-label="Elenco domande preferite"
              value={selectedIds}
              className="flex flex-col gap-2 outline-none"
              onValueChange={(value) => handleSelectionChange(value)}
            >
              {filteredQuestions.map((question) => {
                const disabled = isDisabledQuestion(question);
                const selected = selectedSet.has(question.id);
                return (
                  <ListboxItem
                    key={question.id}
                    value={question.id}
                    disabled={disabled}
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input"
                    >
                      {selected && (
                        <ListboxItemIndicator className="mt-0 border-0" />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="inline-flex items-center bg-muted px-2 py-0.5 rounded-full font-medium text-xs">
                          {getQuestionTypeLabel(question.type)}
                        </span>
                        {question.type === "codebase" && (
                          <span className="inline-flex items-center gap-1 bg-muted/60 px-2 py-0.5 rounded-full text-muted-foreground text-xs">
                            {question.archiveUrl ? (
                              <>
                                <FileArchive className="size-3" />
                                ZIP
                              </>
                            ) : (
                              <>
                                <GitBranch className="size-3" />
                                Git
                              </>
                            )}
                          </span>
                        )}
                        {question.type === "codebase" && question.timeLimit && (
                          <span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
                            <Clock className="size-3" />
                            {question.timeLimit} min
                          </span>
                        )}
                        {question.keywords.slice(0, 4).map((keyword) => (
                          <span
                            key={keyword}
                            className="px-1.5 py-0.5 border rounded text-muted-foreground text-xs"
                          >
                            {keyword}
                          </span>
                        ))}
                      </div>
                      <p className="text-sm line-clamp-2">{question.question}</p>
                      {disabled && (
                        <p className="mt-1 text-muted-foreground text-xs">
                          È già presente una domanda Codebase nell&apos;esercizio
                        </p>
                      )}
                    </div>
                  </ListboxItem>
                );
              })}
            </Listbox>
          </>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Annulla
        </Button>
        <Button onClick={handleAddQuestions} disabled={selectedIds.length === 0}>
          Aggiungi {selectedIds.length > 0 ? `(${selectedIds.length})` : ""}
        </Button>
      </DialogFooter>
    </>
  );
}
