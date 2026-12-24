import { BlockLabel } from "@/components/detail-blocks";
import { CodeHighlight } from "@/components/exercises/code-highlight";
import { Badge } from "@/components/ui/badge";

type CodeSnippetDisplayProps = {
  question: {
    codeSnippet?: string;
    sampleSolution?: string;
    language?: string;
  };
};

export const CodeSnippetDisplay = ({ question }: CodeSnippetDisplayProps) => {
  const blocks = [
    { label: "Snippet di codice", code: question.codeSnippet },
    { label: "Soluzione di esempio", code: question.sampleSolution },
  ];

  return (
    <div className="flex flex-col gap-3">
      {blocks.map(
        ({ label, code }) =>
          code && (
            <div key={label} className="flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <BlockLabel>{label}</BlockLabel>
                {question.language && (
                  <Badge variant="secondary" className="text-xs">
                    {question.language}
                  </Badge>
                )}
              </div>
              <CodeHighlight
                code={code}
                language={question.language || "javascript"}
              />
            </div>
          ),
      )}
    </div>
  );
};
