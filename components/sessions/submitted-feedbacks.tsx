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

  const scores = feedbacks.flatMap((feedback) =>
    feedback.exerciseScore == null ? [] : [feedback.exerciseScore],
  );

  return (
    <div className="flex flex-col gap-3">
    {scores.length > 1 && (
      <p className="text-sm">
        Media dei punti dell&apos;esercizio:{" "}
        <strong>{Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length)}/100</strong>{" "}
        <span className="text-muted-foreground">(solo informativa)</span>
      </p>
    )}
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
          {feedback.exerciseScore != null && (
            <p className="text-sm">Punti dell&apos;esercizio: {feedback.exerciseScore}/100</p>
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
            <PracticalInfoSummary info={feedback.practicalInfo} engagementType={engagementType} />
          )}
        </li>
      ))}
    </ul>
    </div>
  );
}

export function PracticalInfoSummary({
  info,
  engagementType,
}: {
  info: NonNullable<SubmittedFeedback["practicalInfo"]>;
  engagementType?: EngagementType;
}) {
  if (
    info.expectedCompensation == null &&
    !info.noticePeriod &&
    !info.availableFrom &&
    !info.workMode &&
    !info.location
  ) {
    return null;
  }

  return (
    <div className="flex flex-col gap-0.5 text-muted-foreground text-xs">
      <span className="font-medium text-foreground">
        Informazioni pratiche
      </span>
      {info.expectedCompensation != null && (
        <span>
          {engagementType
            ? compensationLabel(engagementType)
            : "Retribuzione attesa"}
          : {info.expectedCompensation} €
        </span>
      )}
      {info.noticePeriod && (
        <span>Preavviso: {info.noticePeriod}</span>
      )}
      {info.availableFrom && (
        <span>Disponibile dal: {info.availableFrom}</span>
      )}
      {info.workMode && (
        <span>
          Modalità: {WORK_MODE_LABEL[info.workMode]}
        </span>
      )}
      {info.location && (
        <span>Luogo: {info.location}</span>
      )}
    </div>
  );
}
