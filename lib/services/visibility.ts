/**
 * Visibility
 *
 * What a user may read of an application or a session, decided from their
 * actor and their relation to the position and the session. The dashboard
 * reads (lib/data) apply it after the cached query, so every page of the
 * same user gets the same answer. Pure: no database, no Next.js import.
 *
 * - candidate: an interviewer reads an application only when on the panel of
 *   one of its sessions, and then only the candidate's name, the CV and their
 *   own sessions; never the email. Every Responsabile and the admin read the
 *   whole application.
 * - official practical info: the position's responsible and the admin.
 * - feedback: on a panel, the colleagues' feedback only after one's own is
 *   sent; off the panel, every Responsabile and the admin as it arrives.
 *   The evaluation of the exercise follows the same rule. Who already sent
 *   is never hidden.
 * - final decision: other responsibles read outcome, date and author only;
 *   an interviewer nothing.
 */

import type { ApplicationDetail, StoryPhase } from "@/lib/data/applications";
import type { ActorType } from "@/lib/prisma/client";

/** The user who reads */
export type Viewer = { userId: string; actor: ActorType };

/** The viewer's relation to a position */
export type Access =
  | "responsible"
  | "other-responsible"
  | "admin"
  | "interviewer";

export function accessOf(ownerId: string, viewer: Viewer): Access {
  if (viewer.actor === "admin") return "admin";
  if (viewer.actor === "interviewer") return "interviewer";
  return viewer.userId === ownerId ? "responsible" : "other-responsible";
}

const onPanel = (
  session: { interviewers: { userId: string }[] },
  userId: string,
) => session.interviewers.some((person) => person.userId === userId);

/** Whether the viewer reads the colleagues' submitted feedback of a session */
export function seesColleagueFeedback(
  session: { interviewers: { userId: string }[] },
  viewer: Viewer,
  ownSubmitted: boolean,
): boolean {
  return onPanel(session, viewer.userId)
    ? ownSubmitted
    : viewer.actor !== "interviewer";
}

/** What an interviewer reads of an application: the candidate and their own sessions */
export type InterviewerApplicationView = {
  access: "interviewer";
  id: string;
  candidate: {
    id: string;
    firstName: string;
    lastName: string;
    resumeUrl: string | null;
  };
  position: { id: string; title: string; ownerId: string; ownerName: string };
  sessions: {
    id: string;
    phaseName: string;
    status: StoryPhase["sessions"][number]["status"];
    scheduledAt: Date;
  }[];
};

export type FullApplicationView = ApplicationDetail & {
  access: Exclude<Access, "interviewer">;
};

export type ApplicationView = InterviewerApplicationView | FullApplicationView;

export function applicationFor(
  detail: ApplicationDetail | null,
  viewer: Viewer,
): ApplicationView | null {
  if (!detail) return null;
  const access = accessOf(detail.position.ownerId, viewer);

  if (access === "interviewer") {
    const sessions = detail.phases.flatMap((phase) =>
      phase.sessions
        .filter((session) => onPanel(session, viewer.userId))
        .map((session) => ({
          id: session.id,
          phaseName: phase.name,
          status: session.status,
          scheduledAt: session.scheduledAt,
        })),
    );
    if (sessions.length === 0) return null;
    const { candidate, position } = detail;
    return {
      access,
      id: detail.id,
      candidate: {
        id: candidate.id,
        firstName: candidate.firstName,
        lastName: candidate.lastName,
        resumeUrl: candidate.resumeUrl,
      },
      position: {
        id: position.id,
        title: position.title,
        ownerId: position.ownerId,
        ownerName: position.ownerName,
      },
      sessions,
    };
  }

  const official = access !== "other-responsible";
  return {
    ...detail,
    access,
    practicalInfo: official ? detail.practicalInfo : null,
    decision:
      detail.decision && !official
        ? {
            ...detail.decision,
            reason: null,
            note: null,
            salary: null,
            contractType: null,
            dailyRate: null,
            durationMonths: null,
          }
        : detail.decision,
    phases: detail.phases.map((phase) => ({
      ...phase,
      sessions: phase.sessions.map((session) =>
        seesColleagueFeedback(
          session,
          viewer,
          session.submittedBy.includes(viewer.userId),
        )
          ? session
          : {
              ...session,
              feedbacks: [],
              exerciseOutcomeSummary: [],
              exerciseAttempt: session.exerciseAttempt && {
                ...session.exerciseAttempt,
                exerciseScore: null,
              },
            },
      ),
    })),
  };
}

/** A session read: null when the viewer may not open it; never the email to an interviewer */
export function sessionFor<
  T extends {
    interviewers: { userId: string }[];
    applicationForm: { email: string | null };
  },
>(session: T | null, viewer: Viewer): T | null {
  if (!session) return null;
  if (viewer.actor !== "interviewer") return session;
  if (!onPanel(session, viewer.userId)) return null;
  return { ...session, applicationForm: { email: null } };
}

/**
 * The viewer behind the signed-in user. Without one, nobody: the least
 * entitled actor on no panel, who reads nothing.
 */
export const viewerOf = (
  user: { id: string; actor: ActorType } | null,
): Viewer =>
  user ? { userId: user.id, actor: user.actor } : { userId: "", actor: "interviewer" };
