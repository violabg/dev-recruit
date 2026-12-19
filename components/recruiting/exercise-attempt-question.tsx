"use client";
import { CodeHighlight } from "@/components/exercises/code-highlight";
import { VoiceTextarea } from "@/components/recruiting/voice-textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@/components/ui/resizable";
import { FlexibleQuestion } from "@/lib/schemas";
import Editor from "@monaco-editor/react";
import { useAppTheme } from "@/lib/preferences";
import { useEffect, useState } from "react";

type QuestionAnswer = string | { code: string } | null;

interface QuestionProps {
  question: FlexibleQuestion;
  questionNumber: number;
  onAnswerChange: (answer: QuestionAnswer) => void;
  currentAnswer: QuestionAnswer;
  /** Exercise attempt token: authorises voice transcription for this candidate */
  exerciseAttemptToken: string;
}

export function ExerciseAttemptQuestion({
  question,
  questionNumber,
  onAnswerChange,
  currentAnswer,
  exerciseAttemptToken,
}: QuestionProps) {
  const { theme, resolvedTheme } = useAppTheme();

  // Use resolvedTheme to handle 'system' theme properly
  const monacoTheme =
    resolvedTheme === "dark" || theme === "dark" ? "vs-dark" : "light";

  // Compute initial values from currentAnswer
  const getInitialAnswer = (): string | null => {
    if (typeof currentAnswer === "string") return currentAnswer;
    return null;
  };
  const getInitialCode = (): string => {
    if (
      currentAnswer &&
      typeof currentAnswer === "object" &&
      "code" in currentAnswer
    ) {
      return currentAnswer.code;
    }
    return "";
  };

  // Reset answer and code when question changes
  const [answer, setAnswer] = useState<string | null>(getInitialAnswer);
  const [code, setCode] = useState<string>(getInitialCode);

  // Track question.dbId to detect when question changes
  const [lastQuestionId, setLastQuestionId] = useState(question.dbId);

  // Reset state when question changes (render-time sync)
  if (question.dbId !== lastQuestionId) {
    setLastQuestionId(question.dbId);
    if (typeof currentAnswer === "string") {
      setAnswer(currentAnswer);
      setCode("");
    } else if (
      currentAnswer &&
      typeof currentAnswer === "object" &&
      "code" in currentAnswer
    ) {
      setAnswer(null);
      setCode(currentAnswer.code);
    } else {
      setAnswer(null);
      setCode("");
    }
  }

  // Report answer changes to parent
  useEffect(() => {
    if (question.type === "code_snippet") {
      onAnswerChange(code ? { code } : null);
    } else {
      // Treat empty string as null (no answer)
      onAnswerChange(answer && answer.trim() ? answer : null);
    }
  }, [answer, code, question.type, onAnswerChange]);

  return (
    <Card key={questionNumber}>
      <CardHeader>
        <CardTitle className="text-xl">
          {questionNumber}. {question.question}
        </CardTitle>
        {question.type === "code_snippet" && (
          <CardDescription>
            {question.language && <span>Linguaggio: {question.language}</span>}
          </CardDescription>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {question.type === "multiple_choice" && (
          <RadioGroup
            aria-label={question.question}
            value={answer?.toString() ?? null}
            onValueChange={(value) => setAnswer(value)}
            className="flex flex-col gap-3"
          >
            {question.options?.map((option: string, index: number) => (
              <div
                key={`${question.dbId ?? questionNumber}-${index}-${option}`}
                className="flex items-center gap-2 p-3 border rounded-md"
              >
                <RadioGroupItem
                  value={index.toString()}
                  id={`option-${index}`}
                />
                <Label htmlFor={`option-${index}`} className="flex-1">
                  {option}
                </Label>
              </div>
            ))}
          </RadioGroup>
        )}

        {(question.type === "open_question" ||
          question.type === "behavioral_scenario") && (
          <VoiceTextarea
            value={answer}
            onChange={setAnswer}
            exerciseAttemptToken={exerciseAttemptToken}
          />
        )}

        {question.type === "code_snippet" && (
          question.codeSnippet ? (
            <Resizable
              orientation="vertical"
              className="h-[540px] rounded-md border"
            >
              <ResizablePanel defaultSize={42} minSize={20} className="p-3">
                <h3 className="mb-2 font-medium text-sm">Codice:</h3>
                <CodeHighlight
                  code={question.codeSnippet}
                  language={question.language || "javascript"}
                />
              </ResizablePanel>
              <ResizableHandle aria-label="Ridimensiona area codice e soluzione" />
              <ResizablePanel defaultSize={58} minSize={30} className="flex flex-col p-3">
                <h3 className="mb-2 font-medium text-sm">La tua soluzione:</h3>
                <div className="min-h-0 flex-1 overflow-hidden rounded-md border">
                  <Editor
                    height="100%"
                    language={question.language || "javascript"}
                    theme={monacoTheme}
                    value={code}
                    onChange={(value) => setCode(value || "")}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 14,
                      lineNumbers: "on",
                      roundedSelection: false,
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      tabSize: 2,
                      wordWrap: "on",
                      folding: true,
                      contextmenu: true,
                      selectOnLineNumbers: true,
                      scrollbar: {
                        vertical: "visible",
                        horizontal: "visible",
                      },
                    }}
                  />
                </div>
              </ResizablePanel>
            </Resizable>
          ) : (
            <div>
              <h3 className="mb-2 font-medium">La tua soluzione:</h3>
              <div className="border rounded-md overflow-hidden">
                <Editor
                  height="300px"
                  language={question.language || "javascript"}
                  theme={monacoTheme}
                  value={code}
                  onChange={(value) => setCode(value || "")}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 14,
                    lineNumbers: "on",
                    roundedSelection: false,
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 2,
                    wordWrap: "on",
                    folding: true,
                    contextmenu: true,
                    selectOnLineNumbers: true,
                    scrollbar: {
                      vertical: "visible",
                      horizontal: "visible",
                    },
                  }}
                />
              </div>
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}
