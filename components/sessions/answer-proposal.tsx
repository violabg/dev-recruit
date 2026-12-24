import type { EvaluationResult } from "@/lib/schemas/evaluation";

const POINTS = [
  ["strengths", "Punti di forza", "text-success"],
  ["weaknesses", "Punti deboli", "text-warning"],
] as const;

/** What the AI proposed for one answer: always signed as the AI's, next to the person's own points. */
export function AnswerProposal({ proposal }: { proposal: EvaluationResult }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted p-3">
      <p className="font-semibold text-heading">
        Proposta dell&apos;AI · {proposal.score}/10
      </p>
      {proposal.evaluation && <p>{proposal.evaluation}</p>}
      <div className="grid gap-3 @2xl/page:grid-cols-2">
        {POINTS.map(
          ([key, title, tint]) =>
            proposal[key].length > 0 && (
              <div key={key}>
                <p className={`font-medium ${tint}`}>{title}</p>
                <ul className="list-disc ps-5">
                  {proposal[key].map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ),
        )}
      </div>
    </div>
  );
}
