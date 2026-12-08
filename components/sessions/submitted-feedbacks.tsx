import { formatDayMonthTime } from "@/lib/utils/dates";
import {
  compensationLabel,
  EXERCISE_OUTCOME_LABEL,
  WORK_MODE_LABEL,
} from "@/lib/presentation/session";
import type { StoryPhase } from "@/lib/data/applications";
import type { EngagementType } from "@/lib/prisma/client";

type SubmittedFeedback = Omit<
  StoryPhase["sessions"][number]["feedbacks"][number],
  "interviewerId"
>;

/** Read-only list of the submitted feedbacks of one session. */
export function SubmittedFeedbacks({
  feedbacks,
  engagementType,
}: {
  feedbacks: SubmittedFeedback[];
  engagementType?: EngagementType;
}) {
  if (feedbacks.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nessun riscontro inviato.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {feedbacks.map((feedback) => (
        <li key={feedback.id} className="flex flex-col gap-2 bg-card p-3 border rounded-lg">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium text-sm">{feedback.interviewerName}</span>
            <span className="text-muted-foreground text-xs">
              {formatDayMonthTime(feedback.submittedAt)}
            </span>
          </div>

          {feedback.exerciseOutcome && (
            <p className="text-sm">
              Esito dell&apos;esercizio: {EXERCISE_OUTCOME_LABEL[feedback.exerciseOutcome]}
            </p>
          )}

          {feedback.items.some((item) => item.checked || item.note) && (
            <ul className="flex flex-col gap-1 text-sm">
              {feedback.items
                .filter((item) => item.checked || item.note)
                .map((item, index) => (
                  <li key={`${feedback.id}-${index}`} className="flex gap-2">
                    <span aria-hidden>{item.checked ? "✓" : "•"}</span>
                    <span>
                      {item.text}
                      {item.note ? ` — ${item.note}` : ""}
                    </span>
                  </li>
                ))}
            </ul>
          )}

          {feedback.notes && (
            <p className="text-sm whitespace-pre-wrap">{feedback.notes}</p>
          )}

          {feedback.practicalInfo && (
            <div className="flex flex-col gap-0.5 text-muted-foreground text-xs">
              <span className="font-medium text-foreground">
                Informazioni pratiche
              </span>
              {feedback.practicalInfo.expectedCompensation != null && (
                <span>
                  {engagementType
                    ? compensationLabel(engagementType)
                    : "Retribuzione attesa"}
                  : {feedback.practicalInfo.expectedCompensation} €
                </span>
              )}
              {feedback.practicalInfo.noticePeriod && (
                <span>Preavviso: {feedback.practicalInfo.noticePeriod}</span>
              )}
              {feedback.practicalInfo.availableFrom && (
                <span>Disponibile dal: {feedback.practicalInfo.availableFrom}</span>
              )}
              {feedback.practicalInfo.workMode && (
                <span>
                  Modalità: {WORK_MODE_LABEL[feedback.practicalInfo.workMode]}
                </span>
              )}
              {feedback.practicalInfo.location && (
                <span>Luogo: {feedback.practicalInfo.location}</span>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
