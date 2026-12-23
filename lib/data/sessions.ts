import { fullName } from "@/lib/presentation/person";
import prisma from "@/lib/prisma";
import type { EngagementType, PhaseType } from "@/lib/prisma/client";
import { Prisma } from "@/lib/prisma/client";
import {
  answerEvaluationsSchema,
  practicalInfoSchema,
  type AnswerEvaluations,
  type PracticalInfo,
  type SavedQuestion,
  type SessionFeedbackStatus,
  type SessionStatus,
  type AdvanceOpinion,
  type ExerciseOutcome,
} from "@/lib/schemas";
import { CLOSED_STAGES } from "@/lib/utils/application-stage";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { mapExerciseQuestionsToFlexible } from "@/lib/utils/question-utils";
import { cacheLife, cacheTag } from "next/cache";
import type { UserOption } from "./users";
import { toPaging, pageMeta, type PageMeta } from "./pagination";
import {
  seesColleagueFeedback,
  sessionFor,
  type Viewer,
} from "@/lib/services/visibility";

/**
 * Session reads. The preparation is cached; the live and feedback reads are
 * uncached because they show the current draft and the exercise of one session.
 * Never another interviewer's draft before their submission.
 */


const parsePracticalInfo = (
  raw: Prisma.JsonValue | null,
): PracticalInfo | null => {
  if (raw === null) return null;
  const parsed = practicalInfoSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/** An interviewer's own points of the exercise; null when none was saved */
const parseAnswerEvaluations = (raw: Prisma.JsonValue | null): AnswerEvaluations | null =>
  answerEvaluationsSchema.safeParse(raw).data ?? null;

export type SchedulingData = {
  applicationPhaseId: string;
  applicationId: string;
  candidateName: string;
  positionTitle: string;
  phaseName: string;
  positionId: string;
  owner: { id: string; name: string };
  positionPhaseId: string;
  isPrepared: boolean;
  defaultInterviewerIds: string[];
  interviewerOptions: UserOption[];
  hasActiveSession: boolean;
  activeSessionId: string | null;
};

/** Data of the scheduling form of an application phase. */
export async function getSchedulingData(
  applicationPhaseId: string,
): Promise<SchedulingData | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CacheTags.USERS, entityTag.applicationPhase(applicationPhaseId));

  const phase = await prisma.applicationPhase.findUnique({
    where: { id: applicationPhaseId },
    select: {
      id: true,
      applicationId: true,
      positionPhaseId: true,
      application: {
        select: {
          candidateId: true,
          candidate: { select: { firstName: true, lastName: true } },
          position: {
            select: {
              id: true,
              title: true,
              owner: { select: { id: true, name: true } },
            },
          },
        },
      },
      positionPhase: {
        select: {
          name: true,
          preparation: {
            select: {
              items: { where: { kind: "checklist" }, select: { id: true } },
              interviewers: { select: { userId: true } },
            },
          },
        },
      },
      sessions: {
        where: { status: { in: ["scheduled", "in_progress"] } },
        select: { id: true },
      },
    },
  });

  if (!phase) {
    // The undo of a correction can bring it back
    cacheTag(CacheTags.APPLICATION_PHASES);
    return null;
  }

  cacheTag(
    entityTag.candidate(phase.application.candidateId),
    entityTag.position(phase.application.position.id),
  );

  const interviewerOptions = await prisma.user.findMany({
    // Anyone active can interview, the responsible included
    where: { banned: false },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  });

  return {
    applicationPhaseId: phase.id,
    applicationId: phase.applicationId,
    candidateName: fullName(phase.application.candidate),
    positionTitle: phase.application.position.title,
    phaseName: phase.positionPhase.name,
    positionId: phase.application.position.id,
    owner: phase.application.position.owner,
    positionPhaseId: phase.positionPhaseId,
    isPrepared:
      (phase.positionPhase.preparation?.items.length ?? 0) > 0 &&
      (phase.positionPhase.preparation?.interviewers.length ?? 0) > 0,
    defaultInterviewerIds:
      phase.positionPhase.preparation?.interviewers.map(
        (interviewer) => interviewer.userId,
      ) ?? [],
    interviewerOptions,
    hasActiveSession: phase.sessions.length > 0,
    activeSessionId: phase.sessions[0]?.id ?? null,
  };
}

export type SessionPreparationView = {
  id: string;
  applicationId: string;
  status: SessionStatus;
  scheduledAt: Date;
  durationMinutes: number;
  meetingUrl: string | null;
  sequence: number;
  candidate: {
    id: string;
    firstName: string;
    lastName: string;
    resumeUrl: string | null;
  };
  /** The candidate's email: null for an interviewer */
  applicationForm: { email: string | null };
  position: {
    id: string;
    title: string;
    engagementType: EngagementType;
    owner: { id: string; name: string };
  };
  phase: { id: string; name: string; type: PhaseType };
  checklist: { id: string; text: string; order: number }[];
  questions: { id: string; text: string; order: number }[];
  personalizedQuestions: {
    id: string;
    text: string;
    order: number;
    origin: string;
    sourceRef: string | null;
  }[];
  exercise: {
    exerciseId: string;
    title: string;
    timeLimit: number | null;
    questionCount: number;
    regularQuestionCount: number;
    codebase: {
      title: string;
      repositoryUrl: string | null;
      archiveUrl: string | null;
      archiveName: string | null;
      archiveSize: number | null;
      timeLimit: number | null;
      keywords: string[];
    } | null;
  } | null;
  interviewers: { userId: string; name: string }[];
};

/** Uncached preparation read: never other phases, decisions, reasons or practical info. */
async function readSessionPreparation(
  sessionId: string,
): Promise<SessionPreparationView | null> {
  const session = await prisma.phaseSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      durationMinutes: true,
      meetingUrl: true,
      sequence: true,
      interviewers: {
        select: { userId: true, user: { select: { name: true } } },
      },
      questions: {
        orderBy: { order: "asc" },
        select: { id: true, text: true, order: true, origin: true, sourceRef: true },
      },
      applicationPhase: {
        select: {
          applicationId: true,
          positionPhase: {
            select: {
              id: true,
              name: true,
              type: true,
              preparation: {
                select: {
                  items: {
                    orderBy: { order: "asc" },
                    select: { id: true, kind: true, text: true, order: true },
                  },
                },
              },
              exercises: {
                select: {
                  id: true,
                  title: true,
                  timeLimit: true,
                  _count: { select: { exerciseQuestions: true } },
                  exerciseQuestions: {
                    orderBy: { order: "asc" },
                    select: {
                      question: {
                        select: {
                          type: true,
                          question: true,
                          repositoryUrl: true,
                          archiveUrl: true,
                          archiveName: true,
                          archiveSize: true,
                          timeLimit: true,
                          keywords: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          application: {
            select: {
              candidate: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  resumeUrl: true,
                  email: true,
                },
              },
              position: {
                select: {
                  id: true,
                  title: true,
                  engagementType: true,
                  owner: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) return null;

  const phase = session.applicationPhase.positionPhase;
  const exercise = phase.exercises[0] ?? null;
  const items = phase.preparation?.items ?? [];
  const exerciseQuestionRows = exercise?.exerciseQuestions ?? [];
  const codebaseRow =
    exerciseQuestionRows.find((row) => row.question.type === "codebase")
      ?.question ?? null;
  const totalQuestionCount =
    exercise?._count.exerciseQuestions ?? exerciseQuestionRows.length;
  const regularQuestionCount =
    exerciseQuestionRows.length > 0
      ? exerciseQuestionRows.filter((row) => row.question.type !== "codebase")
          .length
      : totalQuestionCount;

  return {
    id: session.id,
    applicationId: session.applicationPhase.applicationId,
    status: session.status,
    scheduledAt: session.scheduledAt,
    durationMinutes: session.durationMinutes,
    meetingUrl: session.meetingUrl,
    sequence: session.sequence,
    candidate: {
      id: session.applicationPhase.application.candidate.id,
      firstName: session.applicationPhase.application.candidate.firstName,
      lastName: session.applicationPhase.application.candidate.lastName,
      resumeUrl: session.applicationPhase.application.candidate.resumeUrl,
    },
    applicationForm: {
      email: session.applicationPhase.application.candidate.email,
    },
    position: session.applicationPhase.application.position,
    phase: { id: phase.id, name: phase.name, type: phase.type },
    checklist: items
      .filter((item) => item.kind === "checklist")
      .map((item) => ({ id: item.id, text: item.text, order: item.order })),
    questions: items
      .filter((item) => item.kind === "question")
      .map((item) => ({ id: item.id, text: item.text, order: item.order })),
    personalizedQuestions: session.questions.map((question) => ({
      id: question.id,
      text: question.text,
      order: question.order,
      origin: question.origin,
      sourceRef: question.sourceRef,
    })),
    exercise: exercise
      ? {
          exerciseId: exercise.id,
          title: exercise.title,
          timeLimit: exercise.timeLimit,
          questionCount: totalQuestionCount,
          regularQuestionCount,
          codebase: codebaseRow
            ? {
                title: codebaseRow.question,
                repositoryUrl: codebaseRow.repositoryUrl,
                archiveUrl: codebaseRow.archiveUrl,
                archiveName: codebaseRow.archiveName,
                archiveSize: codebaseRow.archiveSize,
                timeLimit: codebaseRow.timeLimit,
                keywords: codebaseRow.keywords,
              }
            : null,
        }
      : null,
    interviewers: session.interviewers.map((interviewer) => ({
      userId: interviewer.userId,
      name: interviewer.user.name,
    })),
  };
}

/** Preparation of a session: cached, safe for every panel member. */
export async function getSessionPreparation(
  sessionId: string,
): Promise<SessionPreparationView | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(entityTag.phaseSession(sessionId));

  const view = await readSessionPreparation(sessionId);
  if (!view) {
    // The undo of a correction can bring it back
    cacheTag(CacheTags.PHASE_SESSIONS);
    return null;
  }

  cacheTag(
    entityTag.candidate(view.candidate.id),
    entityTag.position(view.position.id),
  );
  // A question removed from the exercise expires only the exercise
  if (view.exercise) cacheTag(entityTag.exercise(view.exercise.exerciseId));

  return view;
}

export type SessionLiveView = SessionPreparationView & {
  myFeedback: {
    id: string;
    status: SessionFeedbackStatus;
    submittedAt: Date | null;
    notes: string | null;
    opinion: AdvanceOpinion | null;
    exerciseOutcome: ExerciseOutcome | null;
    practicalInfo: PracticalInfo | null;
    /** The viewer's own points of the exercise, editable until sent */
    exerciseScores: AnswerEvaluations | null;
    exerciseScore: number | null;
    items: {
      id: string;
      source: "phase" | "session";
      kind: "checklist" | "question";
      text: string;
      order: number;
      checked: boolean;
      note: string | null;
    }[];
  } | null;
  isInterviewer: boolean;
  exerciseAttempt: {
    id: string;
    token: string;
    status: string;
    codebaseStartedAt: Date | null;
    answers: Prisma.JsonValue;
    questions: SavedQuestion[];
    evaluation: {
      exerciseScore: number | null;
      answerEvaluations: Prisma.JsonValue;
      evaluation: string | null;
    } | null;
  } | null;
  otherFeedbacks: {
    interviewerId: string;
    interviewerName: string;
    submittedAt: Date;
    notes: string | null;
    opinion: AdvanceOpinion | null;
    exerciseOutcome: ExerciseOutcome | null;
    practicalInfo: PracticalInfo | null;
    exerciseScores: AnswerEvaluations | null;
    exerciseScore: number | null;
    items: {
      text: string;
      kind: "checklist" | "question";
      checked: boolean;
      note: string | null;
    }[];
  }[];
};

/** Live session: uncached, current data and only the viewer's own draft. */
export async function getSessionLive(
  sessionId: string,
  viewer: Viewer,
): Promise<SessionLiveView | null> {
  const preparation = sessionFor(
    await readSessionPreparation(sessionId),
    viewer,
  );
  if (!preparation) return null;
  const { userId } = viewer;

  const [myFeedbackRow, exerciseAttemptRow] = await Promise.all([
    prisma.sessionFeedback.findUnique({
      where: {
        sessionId_interviewerId: { sessionId, interviewerId: userId },
      },
      select: {
        id: true,
        status: true,
        submittedAt: true,
        notes: true,
        opinion: true,
        exerciseOutcome: true,
        practicalInfo: true,
        exerciseScores: true,
        exerciseScore: true,
        items: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            source: true,
            kind: true,
            text: true,
            order: true,
            checked: true,
            note: true,
          },
        },
      },
    }),
    prisma.exerciseAttempt.findUnique({
      where: { phaseSessionId: sessionId },
      select: {
        id: true,
        token: true,
        status: true,
        codebaseStartedAt: true,
        answers: true,
        exercise: {
          select: {
            exerciseQuestions: {
              orderBy: { order: "asc" },
              include: { question: true },
            },
          },
        },
        evaluation: {
          select: {
            exerciseScore: true,
            answerEvaluations: true,
            evaluation: true,
          },
        },
      },
    }),
  ]);

  const myFeedback = myFeedbackRow
    ? {
        id: myFeedbackRow.id,
        status: myFeedbackRow.status,
        submittedAt: myFeedbackRow.submittedAt ?? null,
        notes: myFeedbackRow.notes,
        opinion: myFeedbackRow.opinion,
        exerciseOutcome: myFeedbackRow.exerciseOutcome,
        practicalInfo: parsePracticalInfo(myFeedbackRow.practicalInfo),
        exerciseScores: parseAnswerEvaluations(myFeedbackRow.exerciseScores),
        exerciseScore: myFeedbackRow.exerciseScore,
        items: myFeedbackRow.items.map((item) => ({
          ...item,
          source: item.source as "phase" | "session",
          kind: item.kind as "checklist" | "question",
        })),
      }
    : null;

  const seesColleagues = seesColleagueFeedback(
    preparation,
    viewer,
    myFeedback?.status === "submitted",
  );
  const others = seesColleagues
      ? await prisma.sessionFeedback.findMany({
          where: {
            sessionId,
            interviewerId: { not: userId },
            status: "submitted",
          },
          orderBy: { submittedAt: "asc" },
          select: {
            interviewerId: true,
            notes: true,
            opinion: true,
            exerciseOutcome: true,
            practicalInfo: true,
            exerciseScores: true,
            exerciseScore: true,
            submittedAt: true,
            interviewer: { select: { name: true } },
            items: {
              orderBy: { order: "asc" },
              select: { text: true, kind: true, checked: true, note: true },
            },
          },
        })
      : [];

  return {
    ...preparation,
    myFeedback,
    isInterviewer: preparation.interviewers.some(
      (interviewer) => interviewer.userId === userId,
    ),
    exerciseAttempt: exerciseAttemptRow
      ? {
          id: exerciseAttemptRow.id,
          token: exerciseAttemptRow.token,
          status: exerciseAttemptRow.status,
          codebaseStartedAt: exerciseAttemptRow.codebaseStartedAt ?? null,
          answers: exerciseAttemptRow.answers ?? null,
          questions: mapExerciseQuestionsToFlexible(
            exerciseAttemptRow.exercise.exerciseQuestions,
          ),
          evaluation: seesColleagues && exerciseAttemptRow.evaluation
            ? {
                exerciseScore: exerciseAttemptRow.evaluation.exerciseScore,
                answerEvaluations:
                  exerciseAttemptRow.evaluation.answerEvaluations ?? null,
                evaluation: exerciseAttemptRow.evaluation.evaluation,
              }
            : null,
        }
      : null,
    otherFeedbacks: others.flatMap((feedback) =>
      feedback.submittedAt === null
        ? []
        : [
            {
              interviewerId: feedback.interviewerId,
              interviewerName: feedback.interviewer.name,
              submittedAt: feedback.submittedAt,
              notes: feedback.notes,
              opinion: feedback.opinion,
              exerciseOutcome: feedback.exerciseOutcome,
              practicalInfo: parsePracticalInfo(feedback.practicalInfo ?? null),
              exerciseScores: parseAnswerEvaluations(feedback.exerciseScores),
              exerciseScore: feedback.exerciseScore,
              items: feedback.items,
            },
          ],
    ),
  };
}

/** Feedback page: same uncached read as the live page. */
export async function getSessionFeedbackPage(
  sessionId: string,
  viewer: Viewer,
): Promise<SessionLiveView | null> {
  return getSessionLive(sessionId, viewer);
}

/** The session preparation as the viewer may read it; uncached over the cached read. */
export async function getSessionPreparationFor(
  sessionId: string,
  viewer: Viewer,
): Promise<SessionPreparationView | null> {
  return sessionFor(await getSessionPreparation(sessionId), viewer);
}

/** Whether the given interviewer already submitted their feedback for a session. Uncached. */
export async function hasSubmittedFeedback(
  sessionId: string,
  userId: string,
): Promise<boolean> {
  if (!userId) return false;
  const row = await prisma.sessionFeedback.findUnique({
    where: {
      sessionId_interviewerId: { sessionId, interviewerId: userId },
    },
    select: { status: true },
  });
  return row?.status === "submitted";
}

export type InterviewerPhaseSession = {
  id: string;
  status: SessionStatus;
  scheduledAt: Date;
  candidateName: string;
};

/**
 * Sessions of a phase that a given interviewer takes part in. Uncached
 * (depends on the user) and never returns application stage or phase outcome.
 */
export async function getInterviewerSessionsInPhase(
  positionPhaseId: string,
  userId: string,
): Promise<InterviewerPhaseSession[]> {
  if (!userId) return [];
  const rows = await prisma.phaseSession.findMany({
    where: {
      applicationPhase: { positionPhaseId },
      interviewers: { some: { userId } },
    },
    orderBy: { scheduledAt: "desc" },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      applicationPhase: {
        select: {
          application: {
            select: {
              candidate: { select: { firstName: true, lastName: true } },
            },
          },
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    scheduledAt: row.scheduledAt,
    candidateName: fullName(row.applicationPhase.application.candidate),
  }));
}

export type AgendaSession = {
  sessionId: string;
  applicationId: string;
  scheduledAt: Date;
  durationMinutes: number;
  status: SessionStatus;
  meetingUrl: string | null;
  candidateName: string;
  positionTitle: string;
  phaseName: string;
  ownerId: string;
  ownerName: string;
  interviewers: { userId: string; name: string }[];
};

/** Scheduled and in-progress sessions of open applications, by date. */
export async function getAgendaSessions(): Promise<AgendaSession[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(
    CacheTags.PHASE_SESSIONS,
    CacheTags.APPLICATION_PHASES,
    CacheTags.CANDIDATES,
    CacheTags.POSITIONS,
  );

  const rows = await prisma.phaseSession.findMany({
    where: {
      status: { in: ["scheduled", "in_progress"] },
      applicationPhase: {
        application: { stage: { notIn: [...CLOSED_STAGES] } },
      },
    },
    orderBy: { scheduledAt: "asc" },
    select: {
      id: true,
      scheduledAt: true,
      durationMinutes: true,
      status: true,
      meetingUrl: true,
      interviewers: {
        select: { userId: true, user: { select: { name: true } } },
      },
      applicationPhase: {
        select: {
          applicationId: true,
          positionPhase: { select: { name: true } },
          application: {
            select: {
              candidate: { select: { firstName: true, lastName: true } },
              position: {
                select: {
                  title: true,
                  ownerId: true,
                  owner: { select: { name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  return rows.map((row) => ({
    sessionId: row.id,
    applicationId: row.applicationPhase.applicationId,
    scheduledAt: row.scheduledAt,
    durationMinutes: row.durationMinutes,
    status: row.status,
    meetingUrl: row.meetingUrl,
    candidateName: fullName(row.applicationPhase.application.candidate),
    positionTitle: row.applicationPhase.application.position.title,
    phaseName: row.applicationPhase.positionPhase.name,
    ownerId: row.applicationPhase.application.position.ownerId,
    ownerName: row.applicationPhase.application.position.owner.name,
    interviewers: row.interviewers.map((interviewer) => ({
      userId: interviewer.userId,
      name: interviewer.user.name,
    })),
  }));
}

// ====================
// ADMIN READS (uncached: drafts and live data never in a cached read)
// ====================

export type AdminSessionListItem = {
  id: string;
  scheduledAt: Date;
  status: SessionStatus;
  candidateName: string;
  positionTitle: string;
  phaseName: string;
  interviewerNames: string[];
  applicationId: string;
};

export type AdminFeedbackListItem = {
  id: string;
  status: SessionFeedbackStatus;
  interviewerName: string;
  candidateName: string;
  positionTitle: string;
  phaseName: string;
  sessionId: string;
  submittedAt: Date | null;
};

const adminSessionSelect = {
  id: true,
  scheduledAt: true,
  status: true,
  interviewers: { select: { user: { select: { name: true } } } },
  applicationPhase: {
    select: {
      applicationId: true,
      positionPhase: { select: { name: true } },
      application: {
        select: {
          candidate: { select: { firstName: true, lastName: true } },
          position: { select: { title: true } },
        },
      },
    },
  },
} as const;

type AdminSessionRow = {
  id: string;
  scheduledAt: Date;
  status: SessionStatus;
  interviewers: { user: { name: string } }[];
  applicationPhase: {
    applicationId: string;
    positionPhase: { name: string };
    application: {
      candidate: { firstName: string; lastName: string };
      position: { title: string };
    };
  };
};

function toAdminSessionItem(row: AdminSessionRow): AdminSessionListItem {
  return {
    id: row.id,
    scheduledAt: row.scheduledAt,
    status: row.status,
    candidateName: fullName(row.applicationPhase.application.candidate),
    positionTitle: row.applicationPhase.application.position.title,
    phaseName: row.applicationPhase.positionPhase.name,
    interviewerNames: row.interviewers.map(
      (interviewer) => interviewer.user.name,
    ),
    applicationId: row.applicationPhase.applicationId,
  };
}

export async function getAdminSessions(params?: {
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<PageMeta & {
  sessions: AdminSessionListItem[];
}> {
  const { search, page, pageSize } = params ?? {};
  const paging = toPaging(page, pageSize);
  const searchTerm = search?.trim();

  const where: Prisma.PhaseSessionWhereInput = {};

  if (searchTerm) {
    where.OR = [
      {
        applicationPhase: {
          application: {
            candidate: {
              OR: [
                { firstName: { contains: searchTerm, mode: "insensitive" } },
                { lastName: { contains: searchTerm, mode: "insensitive" } },
              ],
            },
          },
        },
      },
      {
        applicationPhase: {
          application: {
            position: {
              title: { contains: searchTerm, mode: "insensitive" },
            },
          },
        },
      },
    ];
  }

  const [rows, totalCount] = await Promise.all([
    prisma.phaseSession.findMany({
      where,
      orderBy: { scheduledAt: "desc" },
      skip: paging.skip,
      take: paging.take,
      select: adminSessionSelect,
    }),
    prisma.phaseSession.count({ where }),
  ]);

  return {
    sessions: rows.map(toAdminSessionItem),
    ...pageMeta(totalCount, paging),
  };
}

export async function getAdminSessionDetail(
  id: string,
): Promise<
  (AdminSessionListItem & {
    durationMinutes: number;
    meetingUrl: string | null;
    /** The final evaluation of the session's exercise, when there is one */
    evaluationId: string | null;
  }) | null
> {
  const row = await prisma.phaseSession.findUnique({
    where: { id },
    select: {
      ...adminSessionSelect,
      durationMinutes: true,
      meetingUrl: true,
      exerciseAttempt: { select: { evaluation: { select: { id: true } } } },
    },
  });

  if (!row) return null;

  return {
    ...toAdminSessionItem(row),
    durationMinutes: row.durationMinutes,
    meetingUrl: row.meetingUrl,
    evaluationId: row.exerciseAttempt?.evaluation?.id ?? null,
  };
}

const adminFeedbackSelect = {
  id: true,
  status: true,
  submittedAt: true,
  interviewer: { select: { name: true } },
  session: {
    select: {
      id: true,
      applicationPhase: {
        select: {
          applicationId: true,
          positionPhase: { select: { name: true } },
          application: {
            select: {
              candidate: { select: { firstName: true, lastName: true } },
              position: { select: { title: true } },
            },
          },
        },
      },
    },
  },
} as const;

type AdminFeedbackRow = {
  id: string;
  status: SessionFeedbackStatus;
  submittedAt: Date | null;
  interviewer: { name: string };
  session: {
    id: string;
    applicationPhase: {
      positionPhase: { name: string };
      application: {
        candidate: { firstName: string; lastName: string };
        position: { title: string };
      };
    };
  };
};

function toAdminFeedbackItem(row: AdminFeedbackRow): AdminFeedbackListItem {
  return {
    id: row.id,
    status: row.status,
    interviewerName: row.interviewer.name,
    candidateName: fullName(
      row.session.applicationPhase.application.candidate,
    ),
    positionTitle: row.session.applicationPhase.application.position.title,
    phaseName: row.session.applicationPhase.positionPhase.name,
    sessionId: row.session.id,
    submittedAt: row.submittedAt,
  };
}

export async function getAdminFeedbacks(params?: {
  page?: number;
  pageSize?: number;
}): Promise<PageMeta & {
  feedbacks: AdminFeedbackListItem[];
}> {
  const { page, pageSize } = params ?? {};
  const paging = toPaging(page, pageSize);

  const [rows, totalCount] = await Promise.all([
    prisma.sessionFeedback.findMany({
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
      skip: paging.skip,
      take: paging.take,
      select: adminFeedbackSelect,
    }),
    prisma.sessionFeedback.count(),
  ]);

  return {
    feedbacks: rows.map(toAdminFeedbackItem),
    ...pageMeta(totalCount, paging),
  };
}

export async function getAdminFeedbackDetail(
  id: string,
): Promise<
  (AdminFeedbackListItem & {
    opinion: AdvanceOpinion | null;
    notes: string | null;
    exerciseOutcome: ExerciseOutcome | null;
  }) | null
> {
  const row = await prisma.sessionFeedback.findUnique({
    where: { id },
    select: {
      ...adminFeedbackSelect,
      opinion: true,
      notes: true,
      exerciseOutcome: true,
    },
  });

  if (!row) return null;

  return {
    ...toAdminFeedbackItem(row),
    opinion: row.opinion,
    notes: row.notes,
    exerciseOutcome: row.exerciseOutcome,
  };
}
