"use client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { QuestionTypeFilter } from "@/hooks/use-question-management";
import { QuestionType } from "@/lib/schemas";
import {
  getQuestionTypeLabel,
  questionTypes,
} from "@/lib/utils/exercise-form-utils";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Heart,
  Plus,
  Sparkles,
} from "lucide-react";

type QuestionsHeaderProps = {
  fieldsLength: number;
  hasCodebase: boolean;
  questionTypeFilter: QuestionTypeFilter;
  setQuestionTypeFilter: (filter: QuestionTypeFilter) => void;
  expandAllQuestions: () => void;
  collapseAllQuestions: () => void;
  /** Whether every question is open: the toggle then collapses them all. */
  allExpanded: boolean;
  onAddQuestion: (type: QuestionType) => void;
  onOpenFavorites?: () => void;
  /** Opens AI generation of a new question of the chosen type. */
  onGenerateQuestion?: (type: QuestionType) => void;
  aiLoading?: boolean;
};

/** Types the AI question dialog can generate (Codebase is not one of them). */
const AI_QUESTION_TYPES: QuestionType[] = [
  "multiple_choice",
  "open_question",
  "code_snippet",
  "behavioral_scenario",
];

export const QuestionsHeader = ({
  fieldsLength,
  hasCodebase,
  questionTypeFilter,
  setQuestionTypeFilter,
  expandAllQuestions,
  collapseAllQuestions,
  allExpanded,
  onAddQuestion,
  onOpenFavorites,
  onGenerateQuestion,
  aiLoading = false,
}: QuestionsHeaderProps) => {
  return (
    <Card>
      <CardHeader>
        <div className="flex @2xl/page:flex-row flex-col @2xl/page:justify-between @2xl/page:items-center gap-4 @2xl/page:gap-0">
          <div>
            <CardTitle>Domande ({fieldsLength})</CardTitle>
            <CardDescription>
              Gestisci e genera domande dell&apos;esercizio utilizzando l&apos;AI
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select
              items={[...questionTypes]}
              value={questionTypeFilter}
              onValueChange={(value) => {
                if (value !== null) {
                  setQuestionTypeFilter(value);
                }
              }}
            >
              <SelectTrigger
                aria-label="Filtra per tipo di domanda"
                className="w-45"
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
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
            {questionTypes.map((type) => {
              if (type.value === "all") return null;
              const disabled = type.value === "codebase" && hasCodebase;

              if (disabled) {
                return (
                  <Tooltip key={type.value}>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled
                          focusableWhenDisabled
                          onClick={() => onAddQuestion(type.value as QuestionType)}
                          className="gap-2"
                        />
                      }
                    >
                      <Plus className="mr-1 size-4 text-primary" />
                      {getQuestionTypeLabel(type.value as QuestionType)}
                    </TooltipTrigger>
                    <TooltipContent>
                      Un esercizio può contenere al massimo una domanda Codebase
                    </TooltipContent>
                  </Tooltip>
                );
              }

              return (
                <Button
                  key={type.value}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onAddQuestion(type.value as QuestionType)}
                  className="gap-2"
                >
                  <Plus className="mr-1 size-4 text-primary" />
                  {getQuestionTypeLabel(type.value as QuestionType)}
                </Button>
              );
            })}
            {onGenerateQuestion && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  disabled={aiLoading}
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-2"
                    />
                  }
                >
                  <Sparkles className="size-4 text-primary" />
                  Genera domanda con AI
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {AI_QUESTION_TYPES.map((type) => (
                    <DropdownMenuItem
                      key={type}
                      onClick={() => onGenerateQuestion(type)}
                    >
                      {getQuestionTypeLabel(type)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {onOpenFavorites && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onOpenFavorites}
                      className="gap-2"
                    />
                  }
                >
                  <Heart className="size-4 text-destructive" />
                  Preferite
                </TooltipTrigger>
                <TooltipContent>Aggiungi domande dai preferiti</TooltipContent>
              </Tooltip>
            )}
        </div>

        {fieldsLength > 0 && (
          <div className="border-t pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={allExpanded ? collapseAllQuestions : expandAllQuestions}
            >
              {allExpanded ? (
                <ChevronsDownUp className="mr-1 size-4" />
              ) : (
                <ChevronsUpDown className="mr-1 size-4" />
              )}
              {allExpanded ? "Comprimi tutto" : "Espandi tutto"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
