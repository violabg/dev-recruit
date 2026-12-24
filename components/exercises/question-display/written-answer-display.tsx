import { BlockLabel } from "@/components/detail-blocks";
import { Badge } from "@/components/ui/badge";

type WrittenAnswerDisplayProps = {
  /** What the keywords are for this type of question */
  keywordsLabel: string;
  question: {
    sampleAnswer?: string;
    keywords?: readonly string[];
  };
};

/** Example answer and keywords of a question answered in writing */
export const WrittenAnswerDisplay = ({
  question,
  keywordsLabel,
}: WrittenAnswerDisplayProps) => {
  return (
    <div className="flex flex-col gap-2">
      {question.sampleAnswer && (
        <>
          <BlockLabel>Risposta di esempio</BlockLabel>
          <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
            {question.sampleAnswer}
          </p>
        </>
      )}
      {question.keywords && question.keywords.length > 0 && (
        <div className="flex flex-col gap-2 mt-2">
          <BlockLabel>{keywordsLabel}</BlockLabel>
          <div className="flex flex-wrap gap-1 mt-1">
            {question.keywords.map((keyword: string, kwIndex: number) => (
              <Badge key={kwIndex} variant="outline">
                {keyword}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
