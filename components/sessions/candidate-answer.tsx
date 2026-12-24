import { CodeHighlight } from "@/components/exercises/code-highlight";

/** What the candidate answered: code as highlighted code, anything else as written. */
export function CandidateAnswer({
  answer,
  language,
}: {
  answer: string;
  /** Set only when the answer is code */
  language?: string;
}) {
  if (!language) {
    return (
      <p className="whitespace-pre-wrap text-muted-foreground">
        Risposta: {answer}
      </p>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="text-muted-foreground">Risposta:</p>
      <CodeHighlight code={answer} language={language} />
    </div>
  );
}
