import { or } from "@prisma/orm-postgres/orm-client";
import type { CollectionRowOf } from "@prisma/orm-postgres/orm-client";
import { fullName } from "@/lib/presentation/person";
import { db } from "@/lib/db";
import { containsPattern, countRows } from "@/lib/db-query";
import type { EngagementType, PhaseType, JsonValue } from "@/lib/db-types";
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

const parsePracticalInfo = (raw: JsonValue | null): PracticalInfo | null => {
  if (raw === null) return null;
  const parsed = practicalInfoSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/** An interviewer's own points of the exercise; null when none was saved */
const parseAnswerEvaluations = (
  raw: JsonValue | null,
): AnswerEvaluations | null =>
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

  const phase = await db.orm.public.ApplicationPhase.where({
    id: applicationPhaseId,
  })
    .select("id", "applicationId", "positionPhaseId")
    .include("application", (a) =>
      a
        .select("candidateId")
        .include("candidate", (c) => c.select("firstName", "lastName"))
        .include("position", (p) =>
          p
            .select("id", "title")
            .include("owner", (u) => u.select("id", "name")),
        ),
    )
    .include("positionPhase", (p) =>
      p.select("name").include("preparation", (p) =>
        p
          .select("id")
          .include("items", (p) => p.where({ kind: "checklist" }).select("id"))
          .include("interviewers", (p) => p.select("userId")),
      ),
    )
    .include("sessions", (s) =>
      s.where((s) => s.status.in(["scheduled", "in_progress"])).select("id"),
    )
    .first();

  if (!phase) {
    // The undo of a correction can bring it back
    cacheTag(CacheTags.APPLICATION_PHASES);
    return null;
  }

  cacheTag(
    entityTag.candidate(phase.application.candidateId),
    entityTag.position(phase.application.position.id),
  );

  // Anyone active can interview, the responsible included
  const interviewerOptions = await db.orm.public.User.where({ banned: false })
    .select("id", "name", "email")
    .orderBy((u) => u.name.asc())
    .all();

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
      keywords: readonly string[];
    } | null;
  } | null;
  interviewers: { userId: string; name: string }[];
};

/** Uncached preparation read: never other phases, decisions, reasons or practical info. */
async function readSessionPreparation(
  sessionId: string,
): Promise<SessionPreparationView | null> {
  const session = await db.orm.public.PhaseSession.where({ id: sessionId })
    .select(
      "id",
      "status",
      "scheduledAt",
      "durationMinutes",
      "meetingUrl",
      "sequence",
    )
    .include("interviewers", (s) =>
      s.select("userId").include("user", (u) => u.select("name")),
    )
    .include("questions", (s) =>
      s
        .select("id", "text", "order", "origin", "sourceRef")
        .orderBy((s) => s.order.asc()),
    )
    .include("applicationPhase", (p) =>
      p
        .select("applicationId")
        .include("positionPhase", (p) =>
          p
            .select("id", "name", "type")
            .include("preparation", (p) =>
              p
                .select("id")
                .include("items", (p) =>
                  p
                    .select("id", "kind", "text", "order")
                    .orderBy((p) => p.order.asc()),
                ),
            )
            .include("exercises", (e) =>
              e
                .select("id", "title", "timeLimit")
                .include("exerciseQuestions", (e) =>
                  e
                    .select("id")
                    .include("question", (q) =>
                      q.select(
                        "type",
                        "question",
                        "repositoryUrl",
                        "archiveUrl",
                        "archiveName",
                        "archiveSize",
                        "timeLimit",
                        "keywords",
                      ),
                    )
                    .orderBy((e) => e.order.asc()),
                ),
            ),
        )
        .include("application", (a) =>
          a
            .select("id")
            .include("candidate", (c) =>
              c.select("id", "firstName", "lastName", "resumeUrl", "email"),
            )
            .include("position", (p) =>
              p
                .select("id", "title", "engagementType")
                .include("owner", (u) => u.select("id", "name")),
            ),
        ),
    )
    .first();

  if (!session) return null;

  const phase = session.applicationPhase.positionPhase;
  const exercise = phase.exercises[0] ?? null;
  const items = phase.preparation?.items ?? [];
  const exerciseQuestionRows = exercise?.exerciseQuestions ?? [];
  const codebaseRow =
    exerciseQuestionRows.find((row) => row.question.type === "codebase")
      ?.question ?? null;
  const totalQuestionCount = exerciseQuestionRows.length;
  const regularQuestionCount = exerciseQuestionRows.filter(
    (row) => row.question.type !== "codebase",
  ).length;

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
    answers: JsonValue;
    questions: SavedQuestion[];
    evaluation: {
      exerciseScore: number | null;
      answerEvaluations: JsonValue;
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
    db.orm.public.SessionFeedback.where({ sessionId, interviewerId: userId })
      .select(
        "id",
        "status",
        "submittedAt",
        "notes",
        "opinion",
        "exerciseOutcome",
        "practicalInfo",
        "exerciseScores",
        "exerciseScore",
      )
      .include("items", (s) =>
        s
          .select("id", "source", "kind", "text", "order", "checked", "note")
          .orderBy((s) => s.order.asc()),
      )
      .first(),
    db.orm.public.ExerciseAttempt.where({ phaseSessionId: sessionId })
      .select("id", "token", "status", "codebaseStartedAt", "answers")
      .include("exercise", (e) =>
        e
          .select("id")
          .include("exerciseQuestions", (e) =>
            e.include("question").orderBy((e) => e.order.asc()),
          ),
      )
      .include("evaluation", (e) =>
        e.select("exerciseScore", "answerEvaluations", "evaluation"),
      )
      .first(),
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
    ? await db.orm.public.SessionFeedback.where({
        sessionId,
        status: "submitted",
      })
        .where((s) => s.interviewerId.neq(userId))
        .select(
          "interviewerId",
          "notes",
          "opinion",
          "exerciseOutcome",
          "practicalInfo",
          "exerciseScores",
          "exerciseScore",
          "submittedAt",
        )
        .include("interviewer", (u) => u.select("name"))
        .include("items", (s) =>
          s
            .select("text", "kind", "checked", "note")
            .orderBy((s) => s.order.asc()),
        )
        .orderBy((s) => s.submittedAt.asc())
        .all()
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
  const row = await db.orm.public.SessionFeedback.where({
    sessionId,
    interviewerId: userId,
  })
    .select("status")
    .first();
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
  const rows = await db.orm.public.PhaseSession.where((s) =>
    s.applicationPhase.some({ positionPhaseId }),
  )
    .where((s) => s.interviewers.some({ userId }))
    .select("id", "status", "scheduledAt")
    .include("applicationPhase", (p) =>
      p
        .select("id")
        .include("application", (a) =>
          a
            .select("id")
            .include("candidate", (c) => c.select("firstName", "lastName")),
        ),
    )
    .orderBy((s) => s.scheduledAt.desc())
    .all();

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

  const rows = await db.orm.public.PhaseSession.where((s) =>
    s.status.in(["scheduled", "in_progress"]),
  )
    .where((s) =>
      s.applicationPhase.some((p) =>
        p.application.some((a) => a.stage.notIn([...CLOSED_STAGES])),
      ),
    )
    .select("id", "scheduledAt", "durationMinutes", "status", "meetingUrl")
    .include("interviewers", (s) =>
      s.select("userId").include("user", (u) => u.select("name")),
    )
    .include("applicationPhase", (p) =>
      p
        .select("applicationId")
        .include("positionPhase", (p) => p.select("name"))
        .include("application", (a) =>
          a
            .select("id")
            .include("candidate", (c) => c.select("firstName", "lastName"))
            .include("position", (p) =>
              p
                .select("title", "ownerId")
                .include("owner", (u) => u.select("name")),
            ),
        ),
    )
    .orderBy((s) => s.scheduledAt.asc())
    .all();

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

const adminSession = db.orm.public.PhaseSession.fragment((s) =>
  s
    .select("id", "scheduledAt", "status")
    .include("interviewers", (i) =>
      i.select("userId").include("user", (u) => u.select("name")),
    )
    .include("applicationPhase", (p) =>
      p
        .select("applicationId")
        .include("positionPhase", (p) => p.select("name"))
        .include("application", (a) =>
          a
            .select("id")
            .include("candidate", (c) => c.select("firstName", "lastName"))
            .include("position", (p) => p.select("title")),
        ),
    ),
);

type AdminSessionRow = CollectionRowOf<ReturnType<typeof adminSession>>;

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

  const matching = db.orm.public.PhaseSession.with(
    (q) =>
      searchTerm &&
      q.where((s) =>
        s.applicationPhase.some((p) =>
          p.application.some((a) =>
            or(
              a.candidate.some((c) =>
                or(
                  c.firstName.ilike(containsPattern(searchTerm)),
                  c.lastName.ilike(containsPattern(searchTerm)),
                ),
              ),
              a.position.some((p) =>
                p.title.ilike(containsPattern(searchTerm)),
              ),
            ),
          ),
        ),
      ),
  );

  const [rows, totalCount] = await Promise.all([
    matching
      .with(adminSession)
      .orderBy((s) => s.scheduledAt.desc())
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(matching),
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
  const row = await db.orm.public.PhaseSession.where({ id })
    .with(adminSession)
    .select("id", "scheduledAt", "status", "durationMinutes", "meetingUrl")
    .include("exerciseAttempt", (e) =>
      e.select("id").include("evaluation", (e) => e.select("id")),
    )
    .first();

  if (!row) return null;

  return {
    ...toAdminSessionItem(row),
    durationMinutes: row.durationMinutes,
    meetingUrl: row.meetingUrl,
    evaluationId: row.exerciseAttempt?.evaluation?.id ?? null,
  };
}

const adminFeedback = db.orm.public.SessionFeedback.fragment((f) =>
  f
    .select("id", "status", "submittedAt")
    .include("interviewer", (u) => u.select("name"))
    .include("session", (s) =>
      s.select("id").include("applicationPhase", (p) =>
        p
          .select("applicationId")
          .include("positionPhase", (p) => p.select("name"))
          .include("application", (a) =>
            a
              .select("id")
              .include("candidate", (c) => c.select("firstName", "lastName"))
              .include("position", (p) => p.select("title")),
          ),
      ),
    ),
);

type AdminFeedbackRow = CollectionRowOf<ReturnType<typeof adminFeedback>>;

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
    db.orm.public.SessionFeedback.with(adminFeedback)
      .orderBy([(s) => s.submittedAt.desc(), (s) => s.createdAt.desc()])
      .offset(paging.skip)
      .limit(paging.take)
      .all(),
    countRows(db.orm.public.SessionFeedback),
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
  const row = await db.orm.public.SessionFeedback.where({ id })
    .with(adminFeedback)
    .select(
      "id",
      "status",
      "submittedAt",
      "opinion",
      "notes",
      "exerciseOutcome",
    )
    .first();

  if (!row) return null;

  return {
    ...toAdminFeedbackItem(row),
    opinion: row.opinion,
    notes: row.notes,
    exerciseOutcome: row.exerciseOutcome,
  };
}
