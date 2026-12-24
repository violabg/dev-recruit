import {
  CodebaseDisplay,
  CodeSnippetDisplay,
  MultipleChoiceDisplay,
  WrittenAnswerDisplay,
} from "@/components/exercises/question-display";
import { SaveFavoriteButton } from "@/components/exercises/save-favorite-button";
import { Card, CardContent } from "@/components/ui/card";
import { BlockLabel } from "@/components/detail-blocks";
import { getExerciseById } from "@/lib/data/exercises";

type Props = {
  params: Promise<{ id: string }>;
};

export async function ExerciseQuestionsContent({ params }: Props) {
  const { id } = await params;
  const exercise = await getExerciseById(id);

  if (!exercise || !exercise.questions.length) {
    return (
      <div className="flex flex-col justify-center items-center py-8">
        <p className="text-muted-foreground">Nessuna domanda disponibile</p>
      </div>
    );
  }

  const TYPE_LABEL: Record<string, string> = {
    multiple_choice: "Risposta multipla",
    open_question: "Domanda aperta",
    behavioral_scenario: "Scenario comportamentale",
    code_snippet: "Snippet di codice",
    codebase: "Codebase",
  };

  return (
    <>
      {exercise.questions.map((question, index) => {
        return (
          <Card key={index}>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 font-display font-bold text-muted-foreground text-sm tabular-nums">
                  {index + 1}.
                </span>
                <div className="flex flex-col flex-1 gap-2 min-w-0">
                  <BlockLabel>
                    {TYPE_LABEL[question.type] ?? question.type}
                  </BlockLabel>
                  <p className="font-semibold text-foreground text-base leading-snug whitespace-pre-wrap">
                    {question.question}
                  </p>
                </div>
                <SaveFavoriteButton question={question} />
              </div>

              {question.type === "multiple_choice" && (
                <MultipleChoiceDisplay question={question} />
              )}

              {question.type === "open_question" && (
                <WrittenAnswerDisplay
                  question={question}
                  keywordsLabel="Parole chiave"
                />
              )}

              {question.type === "code_snippet" && (
                <CodeSnippetDisplay question={question} />
              )}

              {question.type === "behavioral_scenario" && (
                <WrittenAnswerDisplay
                  question={question}
                  keywordsLabel="Temi di valutazione"
                />
              )}

              {question.type === "codebase" && (
                <CodebaseDisplay question={question} />
              )}
            </CardContent>
          </Card>
        );
      })}
    </>
  );
}
