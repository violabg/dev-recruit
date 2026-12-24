import {
  SubmittedFeedbacks,
  type SubmittedFeedback,
} from "@/components/sessions/submitted-feedbacks";
import { WorkSection } from "@/components/work-section";
import { readableAnswers } from "@/lib/utils/exercise-answer";
import type { SessionLiveView } from "@/lib/data/sessions";

/**
 * The sent feedbacks of a session as the viewer may read them: one's own
 * first, then the colleagues' ones, in the same comparison the responsible
 * reads on the application.
 */
export function SessionReport({
  session,
  viewerId,
}: {
  session: SessionLiveView;
  viewerId: string;
}) {
  const my = session.myFeedback;
  const own: SubmittedFeedback[] =
    my?.status === "submitted"
      ? [
          {
            id: my.id,
            interviewerId: viewerId,
            interviewerName:
              session.interviewers.find((person) => person.userId === viewerId)
                ?.name ?? "Il tuo riscontro",
            submittedAt: my.submittedAt ?? session.scheduledAt,
            notes: my.notes,
            opinion: my.opinion,
            exerciseOutcome: my.exerciseOutcome,
            practicalInfo: my.practicalInfo,
            exerciseScore: my.exerciseScore,
            exerciseScores: my.exerciseScores,
            exerciseProposals: my.exerciseProposals,
            items: my.items,
          },
        ]
      : [];
  const feedbacks = [
    ...own,
    ...session.otherFeedbacks.map((feedback) => ({
      ...feedback,
      id: feedback.interviewerId,
    })),
  ];

  return (
    <WorkSection
      title={
        own.length === 1 && feedbacks.length === 1
          ? "Il tuo riscontro"
          : "Riscontri degli intervistatori"
      }
    >
      <SubmittedFeedbacks
        feedbacks={feedbacks}
        panelSize={session.interviewers.length}
        engagementType={session.position.engagementType}
        viewerId={viewerId}
        answers={readableAnswers(
          (session.exerciseAttempt?.questions ?? []).map((question) => ({
            ...question,
            id: question.dbId,
          })),
          session.exerciseAttempt?.answers,
        )}
      />
    </WorkSection>
  );
}
