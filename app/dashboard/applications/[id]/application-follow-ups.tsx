import { CandidateNotice } from "@/components/applications/candidate-notice";
import { ProposedResumeNotice } from "@/components/candidates/proposed-resume-notice";
import type { ApplicationDetail } from "@/lib/data/applications";
import { getCandidateNotifiedAt, getProposedResume } from "@/lib/data/follow-ups";
import { outcomeMailHref } from "@/lib/presentation/candidate-notice";
import { fullName } from "@/lib/presentation/person";
import { resumePublicUrl } from "@/lib/services/r2-storage";
import { isClosedStage } from "@/lib/utils/application-stage";

/**
 * What is left to do around the phases, above the story, for whoever organizes
 * the application: tell the candidate the outcome once it is closed, or look at
 * the CV they sent again while it is open.
 */
export async function ApplicationFollowUps({
  detail,
}: {
  detail: ApplicationDetail;
}) {
  const { candidate } = detail;

  if (isClosedStage(detail.stage)) {
    if (candidate.doNotContact) return null;
    return (
      <CandidateNotice
        applicationId={detail.id}
        notifiedAt={await getCandidateNotifiedAt(detail.id, candidate.id)}
        mailHref={outcomeMailHref({
          email: candidate.email,
          firstName: candidate.firstName,
          positionTitle: detail.position.title,
          stage: detail.stage,
        })}
      />
    );
  }

  const proposed = await getProposedResume(candidate.id);
  return (
    proposed && (
      <ProposedResumeNotice
        candidateId={candidate.id}
        candidateName={fullName(candidate)}
        resume={proposed}
        href={resumePublicUrl(proposed.url)}
      />
    )
  );
}
