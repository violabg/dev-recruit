import { AnswerProposal } from "@/components/sessions/answer-proposal";
import { CandidateAnswer } from "@/components/sessions/candidate-answer";
import {
  ADVANCE_OPINION_LABEL,
  ADVANCE_OPINION_TINT,
  compensationLabel,
  EXERCISE_OUTCOME_LABEL,
  EXERCISE_OUTCOME_TINT,
  SESSION_ITEM_GROUPS,
  WORK_MODE_LABEL,
} from "@/lib/presentation/session";
import type { StoryPhase } from "@/lib/data/applications";
import type { ReadableAnswer } from "@/lib/utils/exercise-answer";
import type { EngagementType } from "@/lib/db-types";
import { formatDayMonthTime } from "@/lib/utils/dates";
import {
  buildFeedbackReport,
  reportGapsLabel,
  type ReportItem,
  type ReportRow,
} from "@/lib/utils/feedback-report";
import { cn } from "cn";
import type { ReactNode } from "react";

export type SubmittedFeedback =
  StoryPhase["sessions"][number]["feedbacks"][number];

/** Above this many interviewers the columns are too narrow: always stacked */
const MAX_COLUMNS = 3;

/**
 * The submitted feedbacks of one session, to read and compare: a column per
 * interviewer, stacked where there is no room. Items left out stay visible,
 * and once the whole panel answered those nobody covered stand out.
 */
export function SubmittedFeedbacks({
  feedbacks,
  panelSize,
  engagementType,
  viewerId,
  answers = [],
}: {
  feedbacks: SubmittedFeedback[];
  /** How many interviewers the session has: tells when the report is complete */
  panelSize: number;
  engagementType?: EngagementType;
  /** The viewer, marked "tu" among the interviewers */
  viewerId?: string;
  /** What the candidate answered in the exercise: opens each answer's points and AI proposals */
  answers?: ReadableAnswer[];
}) {
  if (feedbacks.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nessun riscontro inviato.
      </p>
    );
  }

  const report = buildFeedbackReport(feedbacks);
  const complete = feedbacks.length >= panelSize;
  const gaps = complete ? reportGapsLabel(report) : null;
  const wide = feedbacks.length <= MAX_COLUMNS;
  const scores = feedbacks.flatMap((feedback) =>
    feedback.exerciseScore == null ? [] : [feedback.exerciseScore],
  );
  const names = feedbacks.map((feedback) => ({
    id: feedback.id,
    name: feedback.interviewerName,
    you: viewerId !== undefined && feedback.interviewerId === viewerId,
    submittedAt: feedback.submittedAt,
  }));

  /** One row: its name, then one cell per interviewer. */
  const renderRow = (
    key: string,
    label: string,
    cells: ReactNode[],
    gap = false,
  ) => (
    <tr
      key={key}
      className={cn(
        "block border-b py-3 last:border-b-0",
        wide && "@xl/report:table-row",
        gap && "bg-warning/10",
      )}
    >
      <th
        scope="row"
        className={cn(
          "block px-3 text-left align-top font-medium",
          wide && "@xl/report:table-cell @xl/report:py-3 @xl/report:font-normal",
        )}
      >
        {label}
      </th>
      {cells.map((cell, index) => (
        <td
          key={names[index].id}
          className={cn(
            "block px-3 pt-1.5 align-top",
            wide && "@xl/report:table-cell @xl/report:py-3",
          )}
        >
          {names.length > 1 && (
            <span
              className={cn(
                "block text-muted-foreground text-xs",
                wide && "@xl/report:hidden",
              )}
            >
              {names[index].name}
            </span>
          )}
          {cell}
        </td>
      ))}
    </tr>
  );

  const renderGroup = (title: string, missing: string, rows: ReportRow[]) =>
    rows.length > 0 && (
      <tbody className={cn("block", wide && "@xl/report:table-row-group")}>
        <tr className={cn("block border-b", wide && "@xl/report:table-row")}>
          <th
            scope="colgroup"
            colSpan={names.length + 1}
            className={cn(
              "block px-3 pt-6 pb-2 text-left font-display font-semibold text-base text-heading",
              wide && "@xl/report:table-cell",
            )}
          >
            {title}
          </th>
        </tr>
        {rows.map((row) =>
          renderRow(
            row.key,
            row.text,
            row.cells.map((item, index) => (
              <ItemCell
                key={names[index].id}
                item={item}
                missing={missing}
                gap={complete && !row.covered}
              />
            )),
            complete && !row.covered,
          ),
        )}
      </tbody>
    );

  return (
    <div className="@container/report flex flex-col gap-3 text-sm wrap-anywhere">
      {gaps && (
        <p>
          <strong className="text-warning">Da chiarire:</strong> {gaps}
        </p>
      )}
      {scores.length > 1 && (
        <p>
          Media dei punti dell&apos;esercizio:{" "}
          <strong>
            {Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length)}
            /100
          </strong>{" "}
          <span className="text-muted-foreground">(solo informativa)</span>
        </p>
      )}
      <table
        className={cn(
          "block w-full border-collapse",
          wide && "@xl/report:table @xl/report:table-fixed",
        )}
      >
        <caption className="sr-only">Riscontri degli intervistatori</caption>
        <thead className={cn("block", wide && "@xl/report:table-header-group")}>
          <tr
            className={cn(
              "flex flex-wrap gap-x-8 gap-y-2 border-b pb-3",
              wide && "@xl/report:table-row",
            )}
          >
            <td className={cn("hidden", wide && "@xl/report:table-cell")} />
            {names.map((person) => (
              <th
                key={person.id}
                scope="col"
                className="px-3 pb-3 text-left align-top font-semibold text-heading"
              >
                {person.name}
                {person.you && (
                  <span className="font-normal text-muted-foreground"> (tu)</span>
                )}
                <span className="block font-normal text-muted-foreground text-xs">
                  {formatDayMonthTime(person.submittedAt)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cn("block", wide && "@xl/report:table-row-group")}>
          {renderRow(
            "opinion",
            "Andrebbe avanti",
            feedbacks.map((feedback) =>
              feedback.opinion ? (
                <span
                  key={feedback.id}
                  className={cn(
                    "inline-block rounded-md px-2 py-0.5 font-medium",
                    ADVANCE_OPINION_TINT[feedback.opinion],
                  )}
                >
                  {ADVANCE_OPINION_LABEL[feedback.opinion]}
                </span>
              ) : (
                <Missing key={feedback.id}>Parere non indicato</Missing>
              ),
            ),
          )}
          {feedbacks.some((feedback) => feedback.notes) &&
            renderRow(
              "notes",
              "Note",
              feedbacks.map((feedback) =>
                feedback.notes ? (
                  <p key={feedback.id} className="whitespace-pre-wrap">
                    {feedback.notes}
                  </p>
                ) : (
                  <Missing key={feedback.id}>Nessuna nota</Missing>
                ),
              ),
            )}
          {feedbacks.some(
            (feedback) =>
              feedback.exerciseOutcome || feedback.exerciseScore != null,
          ) &&
            renderRow(
              "outcome",
              "Esito dell'esercizio",
              feedbacks.map((feedback) => (
                <OutcomeCell key={feedback.id} feedback={feedback} />
              )),
            )}
        </tbody>
        {renderGroup(
          SESSION_ITEM_GROUPS.checklist,
          "Non verificato",
          report.checklist,
        )}
        {renderGroup(SESSION_ITEM_GROUPS.questions, "Non fatta", report.questions)}
        {feedbacks.some(
          (feedback) =>
            practicalFacts(feedback.practicalInfo, engagementType).length > 0,
        ) && (
          <tbody
            className={cn("block border-t", wide && "@xl/report:table-row-group")}
          >
            {renderRow(
              "practical",
              "Informazioni pratiche",
              feedbacks.map((feedback) => {
                const facts = practicalFacts(
                  feedback.practicalInfo,
                  engagementType,
                );
                return facts.length > 0 ? (
                  <ul key={feedback.id} className="flex flex-col gap-0.5">
                    {facts.map((fact) => (
                      <li key={fact}>{fact}</li>
                    ))}
                  </ul>
                ) : (
                  <Missing key={feedback.id}>Nessun dato</Missing>
                );
              }),
            )}
          </tbody>
        )}
      </table>
      {answers.length > 0 &&
        feedbacks.some((f) => f.exerciseScores || f.exerciseProposals) && (
          <ExerciseDetail answers={answers} feedbacks={feedbacks} names={names} />
        )}
    </div>
  );
}

/** Each answer, closed until asked for: what the candidate wrote, then every interviewer's points with the AI's proposal beside them. */
function ExerciseDetail({
  answers,
  feedbacks,
  names,
}: {
  answers: ReadableAnswer[];
  feedbacks: SubmittedFeedback[];
  names: { name: string; you: boolean }[];
}) {
  return (
    <div
      data-demo-target="exercise-detail"
      className="flex flex-col gap-2 border-t pt-4"
    >
      <h3 className="font-display font-semibold text-base text-heading">
        Dettaglio dell&apos;esercizio
      </h3>
      {answers.map(({ id, question, answer, language }, index) => (
        <details key={id} className="rounded-lg border p-3">
          <summary className="cursor-pointer font-medium">
            {index + 1}. {question}
          </summary>
          <div className="flex flex-col gap-4 pt-3">
            <CandidateAnswer answer={answer} language={language} />
            {feedbacks.map((feedback, column) => {
              const score = feedback.exerciseScores?.[id]?.score;
              const proposal = feedback.exerciseProposals?.[id];
              return (
                <div key={feedback.id} className="flex flex-col gap-2">
                  <p>
                    <strong className="text-heading">
                      {names[column].name}
                      {names[column].you && " (tu)"}
                    </strong>
                    {" · "}
                    {score == null ? "Nessun punto" : `${score}/10`}
                  </p>
                  {proposal && <AnswerProposal proposal={proposal} />}
                </div>
              );
            })}
          </div>
        </details>
      ))}
    </div>
  );
}

function Missing({ gap, children }: { gap?: boolean; children: ReactNode }) {
  return (
    <span
      className={gap ? "font-medium text-warning" : "text-muted-foreground"}
    >
      <span aria-hidden>– </span>
      {children}
    </span>
  );
}

function ItemCell({
  item,
  missing,
  gap,
}: {
  item: ReportItem | null;
  /** What an item without a tick is called: "Non verificato", "Non fatta" */
  missing: string;
  gap: boolean;
}) {
  const note = item?.note?.trim();
  if (!item?.checked) {
    return (
      <>
        <Missing gap={gap}>{missing}</Missing>
        {note && <span className="block whitespace-pre-wrap">{note}</span>}
      </>
    );
  }
  return (
    <span className="flex gap-2">
      <span aria-hidden className="font-bold text-success">
        ✓
      </span>
      <span className="whitespace-pre-wrap">
        {note ? (
          <>
            <span className="sr-only">Sì: </span>
            {note}
          </>
        ) : (
          <span className="text-muted-foreground">Sì, senza nota</span>
        )}
      </span>
    </span>
  );
}

function OutcomeCell({ feedback }: { feedback: SubmittedFeedback }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {feedback.exerciseOutcome ? (
        <span
          className={cn(
            "rounded-md px-2 py-0.5 font-medium",
            EXERCISE_OUTCOME_TINT[feedback.exerciseOutcome],
          )}
        >
          {EXERCISE_OUTCOME_LABEL[feedback.exerciseOutcome]}
        </span>
      ) : (
        <Missing>Nessun esito</Missing>
      )}
      {feedback.exerciseScore != null && (
        <span className="tabular-nums">{feedback.exerciseScore}/100</span>
      )}
    </span>
  );
}

/** The practical fields the interviewer filled, one line each. */
export function practicalFacts(
  info: SubmittedFeedback["practicalInfo"],
  engagementType?: EngagementType,
): string[] {
  if (!info) return [];
  return [
    info.expectedCompensation != null &&
      `${
        engagementType ? compensationLabel(engagementType) : "Retribuzione attesa"
      }: ${info.expectedCompensation} €`,
    info.noticePeriod && `Preavviso: ${info.noticePeriod}`,
    info.availableFrom && `Disponibile dal: ${info.availableFrom}`,
    info.workMode && `Modalità: ${WORK_MODE_LABEL[info.workMode]}`,
    info.location && `Luogo: ${info.location}`,
  ].filter((fact): fact is string => Boolean(fact));
}

export function PracticalInfoSummary({
  info,
  engagementType,
}: {
  info: NonNullable<SubmittedFeedback["practicalInfo"]>;
  engagementType?: EngagementType;
}) {
  const facts = practicalFacts(info, engagementType);
  if (facts.length === 0) return null;

  return (
    <div className="flex flex-col gap-0.5 text-muted-foreground text-xs">
      <span className="font-medium text-foreground">Informazioni pratiche</span>
      {facts.map((fact) => (
        <span key={fact}>{fact}</span>
      ))}
    </div>
  );
}
