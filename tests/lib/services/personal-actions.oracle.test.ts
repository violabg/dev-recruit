/**
 * Every action must reach the right person. A missing colleague's feedback
 * informs the owner, but only the colleague has a turn. Every recorded
 * decision must preserve its author, terms and reason for the administrator.
 *
 * ```ts
 * getActionCenterForUser(owner) // → their positions and their own panel work
 * waitingApplicationIds(ownerQueues) // → excludes waits for colleagues
 * getPendingWorkOverview() // → assignments across owners and panels
 * getAdminDecisionDetail(id) // → null before the decision
 * ```
 *
 * Decision by Paolo Bernardini (GitHub violabg), 2026-12-13, and the queue
 * contracts in tests/lib/data/applications.test.ts. Owner work follows the
 * position. Sessions and feedback follow panel membership. Interviewers
 * prepare incomplete phases assigned by default only.
 * The admin overview groups named tasks by person, oldest known wait first.
 *
 * Each history assigns work to two owners and two panel members. The model
 * starts from the obligations. The driver encodes them as Prisma rows and
 * observes each returned queue, marker and admin record. Equal dates and
 * unordered queues are compared by identity. Page guards and actual cache
 * expiration are outside these reads.
 */
import { differs, oracleProperty, pass, type Observation } from "@tanstack/oracles";
import { vi } from "vitest";
import { cacheLife, cacheTag } from "next/cache";
import { memoryPrisma } from "../../mocks/memory-prisma";
import {
  getActionCenterForUser,
  getAdminDecisionDetail,
  getPendingWorkOverview,
  waitingApplicationIds,
} from "@/lib/data/applications";

vi.mock("@/lib/prisma", async () => ({ default: (await import("../../mocks/memory-prisma")).memoryPrisma.client }));
const authority =
  "Decision by Paolo Bernardini (GitHub violabg), 2026-12-13. Queue rules in tests/lib/data/applications.test.ts and the admin read contracts in lib/data/applications.ts.";
const people = ["anna", "bruno", "carla", "dario"];
const actors = ["owner", "admin", "interviewer"] as const;
const work = [
  "triage",
  "plan",
  "ready",
  "final",
  "scheduled",
  "live",
  "scheduled",
  "completed",
  "completed",
  "completed",
  "completed",
  "closed",
  "stopped",
  "default",
  "prepared",
  "inactive",
  "completed",
  "live",
] as const;
type History = { id: string; actor: (typeof actors)[number]; reverse: boolean };
const histories = people.flatMap((id) =>
  actors.flatMap((actor) => [false, true].map((reverse) => ({ id, actor, reverse }))),
);
const ordered = (ids: string[]) => ids.sort();
const name = (id: string) => "User " + id;
function assignments(h: History) {
  return work.map((task, i) => {
    const ownerId = i % 2 ? "bruno" : "anna";
    const member = h.reverse ? "dario" : "carla";
    const panel = [ownerId, member];
    const submitted = i === 8 ? [ownerId] : i === 9 ? [member] : i === 10 ? panel : [];
    const owed = panel.filter((p) => !submitted.includes(p));
    const positionId = "p" + i,
      applicationId = "a" + i,
      sessionId = "s" + i;
    const phase = { positionId, positionPhaseId: "f" + i, ownerId, positionTitle: "Dev " + i, phaseName: "Phase " + i };
    const candidateName = "Ada Neri" + i;
    return {
      task,
      i,
      ownerId,
      member,
      panel,
      submitted,
      owed,
      phase,
      applicationId,
      sessionId,
      candidateName,
      at: h.reverse ? i + 1 : 30 - i,
    };
  });
}
type Assignment = ReturnType<typeof assignments>[number];
const active = (r: Assignment) => r.task === "live" || r.task === "scheduled";
const preparation = (r: Assignment) => ["default", "prepared", "inactive"].includes(r.task);
function seed(h: History) {
  memoryPrisma.clearReads();
  const rows = assignments(h);
  const sessions = rows.filter((r) => active(r) || ["completed", "closed", "stopped"].includes(r.task));
  const defaults = rows.filter(preparation);
  memoryPrisma.load({
    user: people.map((id) => ({ id, name: name(id), banned: h.reverse && id === "dario" })),
    position: rows.map((r) => ({
      id: r.phase.positionId,
      title: r.phase.positionTitle,
      ownerId: r.ownerId,
      status: r.task === "inactive" ? "closed" : "open",
    })),
    positionPhase: rows.map((r) => ({
      id: r.phase.positionPhaseId,
      positionId: r.phase.positionId,
      order: 1,
      name: r.phase.phaseName,
    })),
    phasePreparation: defaults.map((r) => ({ id: r.phase.positionPhaseId, positionPhaseId: r.phase.positionPhaseId })),
    phasePreparationInterviewer: defaults.map((r) => ({
      id: r.applicationId,
      preparationId: r.phase.positionPhaseId,
      userId: r.member,
    })),
    phasePreparationItem: defaults
      .filter((r) => r.task === "prepared")
      .map((r) => ({ id: r.applicationId, preparationId: r.phase.positionPhaseId, kind: "checklist" })),
    candidate: rows.map((r) => ({ id: "c" + r.i, firstName: "Ada", lastName: "Neri" + r.i })),
    application: rows
      .filter((r) => !preparation(r))
      .map((r) => ({
        id: r.applicationId,
        candidateId: "c" + r.i,
        positionId: r.phase.positionId,
        createdAt: new Date(r.at),
        stage: r.task === "triage" ? "triage" : r.task === "closed" ? "hired" : "in_phases",
        decision: null,
      })),
    applicationPhase: rows
      .filter((r) => !preparation(r) && r.task !== "triage")
      .map((r) => ({
        id: "ap" + r.i,
        applicationId: r.applicationId,
        positionPhaseId: r.phase.positionPhaseId,
        status:
          r.task === "stopped"
            ? "stopped"
            : r.task === "final"
              ? "advanced"
              : r.task === "plan"
                ? "pending"
                : r.task === "ready"
                  ? "awaiting_decision"
                  : "session_planned",
      })),
    phaseSession: sessions.map((r) => ({
      id: r.sessionId,
      applicationPhaseId: "ap" + r.i,
      status: r.task === "live" ? "in_progress" : r.task === "scheduled" ? "scheduled" : "completed",
      scheduledAt: new Date(r.at),
      endedAt: r.i % 2 ? new Date(100 + r.at) : null,
    })),
    sessionInterviewer: sessions.flatMap((r) =>
      r.panel.map((userId) => ({ id: r.sessionId + userId, sessionId: r.sessionId, userId })),
    ),
    sessionFeedback: sessions.flatMap((r) =>
      r.panel.map((interviewerId) => ({
        id: r.sessionId + interviewerId,
        sessionId: r.sessionId,
        interviewerId,
        status: r.submitted.includes(interviewerId) ? "submitted" : "draft",
      })),
    ),
  });
}
const wholeRows = () =>
  memoryPrisma
    .reads()
    .filter((r) => r.whole)
    .map((r) => r.read);
const check = (law: string) => (_h: History, t: readonly Observation[], expected: unknown) =>
  differs(law, law, t[0]?.value, expected) ?? pass;
type Observe = (key: string, value: unknown) => void;
const sortPhase = (a: Assignment["phase"], b: Assignment["phase"]) => a.positionPhaseId.localeCompare(b.positionPhaseId);
const byTime = (a: Assignment, b: Assignment) => a.at - b.at;
oracleProperty({
  id: "assignments/personal",
  histories,
  owns: ["lib/data/applications.ts#getActionCenterForUser", "lib/data/applications.ts#waitingApplicationIds"],
  law: {
    statement:
      "For every person return only their owner and panel actions, preparations and outstanding colleague feedback, marking only their own turns. An interviewer prepares only phases assigned by default.",
    authority,
    limits: "Two owners, two panel alternatives, distinct session times. A role change can leave earlier assignments.",
  },
  model(h: History) {
    const rows = assignments(h);
    const own = rows.filter((r) => r.ownerId === h.id && h.actor !== "interviewer");
    const mine = rows.filter((r) => r.panel.includes(h.id));
    const phases =
      h.actor === "interviewer"
        ? rows.filter((r) => r.task === "default" && r.member === h.id)
        : own.filter((r) => !["final", "closed", "stopped"].includes(r.task) && !preparation(r));
    const targets = (task: string) => own.filter((r) => r.task === task).map((r) => r.applicationId);
    const upcoming = mine.filter(active).sort(byTime);
    const live = upcoming.filter((r) => r.task === "live");
    const feedback = mine.filter((r) => ["completed", "live"].includes(r.task) && r.owed.includes(h.id)).sort(byTime);
    const wait = own.filter((r) => r.task === "completed" && r.owed.includes(r.member)).sort(byTime);
    return {
      wholeRows: [],
      actor: h.actor,
      triage: targets("triage"),
      ready: targets("ready"),
      plan: targets("plan"),
      final: targets("final"),
      phases: phases.map((r) => r.phase).sort(sortPhase),
      sessions: [...live, ...upcoming.filter((r) => r.task === "scheduled")].map((r) => r.sessionId),
      feedback: feedback.map((r) => r.sessionId),
      waiting: wait.map((r) => ({
        sessionId: r.sessionId,
        applicationId: r.applicationId,
        positionId: r.phase.positionId,
        ownerId: r.ownerId,
        positionTitle: r.phase.positionTitle,
        phaseName: r.phase.phaseName,
        candidateName: r.candidateName,
        scheduledAt: r.at,
        endedAt: r.i % 2 ? 100 + r.at : null,
        totalInterviewers: r.panel.length,
        submittedCount: r.submitted.length,
        missingInterviewers: r.owed.map((id) => ({ id, name: name(id) })),
      })),
      markers: ordered([
        ...new Set(
          [...own.filter((r) => ["triage", "plan", "ready", "final"].includes(r.task)), ...upcoming, ...feedback].map(
            (r) => r.applicationId,
          ),
        ),
      ]),
    };
  },
  async driver(h: History, observe: Observe) {
    seed(h);
    try {
      const result = await getActionCenterForUser(h),
        q = result.data;
      const app = (r: { applicationId: string }) => r.applicationId;
      observe("personal", {
        wholeRows: wholeRows(),
        actor: result.actor,
        triage: q.triage.map(app),
        ready: q.readyForDecision.map(app),
        plan: q.withoutSession.map(app),
        final: q.finalDecisions.map(app),
        phases: q.phasesToPrepare.sort(sortPhase),
        sessions: q.upcomingSessions.map((r) => r.sessionId),
        feedback: q.feedbackToWrite.map((r) => r.sessionId),
        waiting: q.waitingForFeedback?.map((r) => ({
          ...r,
          scheduledAt: r.scheduledAt.getTime(),
          endedAt: r.endedAt === null ? null : r.endedAt.getTime(),
        })),
        markers: ordered([...waitingApplicationIds(result)]),
      });
    } catch (e) {
      observe("personal", String(e));
    }
  },
  check: check("personal"),
  calibrations: [
    {
      name: "session membership grants shared preparation",
      law: "personal",
      history: { enumerated: histories.findIndex((h) => h.actor === "interviewer" && h.id === "carla" && !h.reverse) },
      corrupt: (trace) =>
        trace.map((o) => {
          const v = o.value as { phases: object[] };
          return { ...o, value: { ...v, phases: [...v.phases, assignments(histories[0]!)[4]!.phase] } };
        }),
    },
    {
      name: "a colleague's wait becomes my turn",
      law: "personal",
      history: { enumerated: 0 },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: { ...(o.value as object), markers: ["a8"] } })),
    },
  ],
});

// The overview is the union of individual obligations, excluding appointments
// and informational waits. A missing user must not erase the task.
oracleProperty({
  id: "assignments/overview",
  histories,
  owns: ["lib/data/applications.ts#getPendingWorkOverview"],
  law: {
    statement:
      "For every pending admin action preserve the assigned person, action, candidate, destination and age, grouped by person with the oldest dated task first.",
    authority,
    limits: "Two names per panel. Missing user options are represented by the unavailable-user label.",
  },
  model(h: History) {
    const result = [];
    for (const r of assignments(h)) {
      const base = {
        candidateName: r.candidateName,
        positionTitle: r.phase.positionTitle,
        who: name(r.ownerId),
        href: "/dashboard/applications/" + r.applicationId,
        since: null,
      };
      const phase = r.phase.phaseName;
      switch (r.task) {
        case "triage":
          result.push({ ...base, key: "triage-" + r.applicationId, action: "Triage", since: r.at });
          break;
        case "plan":
          result.push({ ...base, key: "session-ap" + r.i, action: "Pianificare la sessione · " + phase });
          break;
        case "ready":
          result.push({ ...base, key: "decision-ap" + r.i, action: "Avanti o stop · " + phase });
          break;
        case "final":
          result.push({
            ...base,
            key: "final-" + r.applicationId,
            href: base.href + "/decision",
            action: "Decisione finale",
          });
          break;
        case "live":
        case "completed":
          for (const id of r.owed)
            result.push({
              ...base,
              key: "feedback-" + r.sessionId + "-" + id,
              href: "/dashboard/sessions/" + r.sessionId,
              action: "Riscontro · " + phase,
              who: id === "dario" ? "Utente non disponibile" : name(id),
              since: r.at,
            });
      }
    }
    return result.sort(
      (a, b) =>
        a.who.localeCompare(b.who, "it") || (a.since ?? Infinity) - (b.since ?? Infinity) || a.key.localeCompare(b.key),
    );
  },
  async driver(h: History, observe: Observe) {
    seed(h);
    try {
      const rows = (await getPendingWorkOverview()).map((r) => ({
        ...r,
        since: r.since === null ? null : r.since.getTime(),
      }));
      // Canonicalize only adjacent ties, preserving any wrong order across groups.
      for (let start = 0; start < rows.length; ) {
        let end = start + 1;
        while (end < rows.length && rows[start]!.who === rows[end]!.who && rows[start]!.since === rows[end]!.since) end++;
        rows.splice(start, end - start, ...rows.slice(start, end).sort((a, b) => a.key.localeCompare(b.key)));
        start = end;
      }
      observe("overview", rows);
    } catch (e) {
      observe("overview", String(e));
    }
  },
  check: check("overview"),
  calibrations: [
    {
      name: "omit a pending action",
      law: "overview",
      history: { enumerated: 0 },
      corrupt: (trace) => trace.map((o) => ({ ...o, value: (o.value as unknown[]).slice(1) })),
    },
  ],
});

// The admin page checks access before this read. The decision record itself
// must belong to the requested application and retain nullable money terms.
oracleProperty({
  id: "assignments/admin-detail",
  histories: ["absent", "open", "hired", "engaged", "rejected"],
  owns: ["lib/data/applications.ts#getAdminDecisionDetail"],
  law: {
    statement:
      "For every admin decision detail return the recorded outcome, reason, author, date and contract terms or null when absent, tagged for candidate and position refresh.",
    authority,
    limits: "After the admin guard. No real cache expiration or routing.",
  },
  model(outcome: string) {
    const row =
      outcome === "open" || outcome === "absent"
        ? null
        : {
            id: "a0",
            candidateName: "Ada Neri0",
            positionTitle: "Dev 0",
            decision: outcome,
            decidedAt: 42,
            decidedByName: outcome === "rejected" ? null : name("anna"),
            decisionReasonId: outcome === "rejected" ? "reason" : null,
            decisionNote: "note",
            decisionSalary: outcome === "hired" ? 55000 : null,
            decisionContractType: outcome === "hired" ? "permanent" : null,
            decisionDailyRate: outcome === "engaged" ? 500 : null,
            decisionDurationMonths: outcome === "engaged" ? 6 : null,
          };
    return { wholeRows: [], row, tags: ["candidates", "positions"], life: ["hours"] };
  },
  async driver(outcome: string, observe: Observe) {
    seed(histories[0]!);
    const db = memoryPrisma.snapshot();
    if (outcome !== "open")
      Object.assign(db.application![0]!, {
        decision: outcome,
        decidedBy: outcome === "rejected" ? null : "anna",
        decidedAt: new Date(42),
        decisionReasonId: outcome === "rejected" ? "reason" : null,
        decisionNote: "note",
        decisionSalary: outcome === "hired" ? 55000 : null,
        decisionContractType: outcome === "hired" ? "permanent" : null,
        decisionDailyRate: outcome === "engaged" ? 500 : null,
        decisionDurationMonths: outcome === "engaged" ? 6 : null,
      });
    memoryPrisma.load(db);
    vi.mocked(cacheLife).mockClear();
    vi.mocked(cacheTag).mockClear();
    try {
      const row = await getAdminDecisionDetail(outcome === "absent" ? "unknown" : "a0");
      observe("record", {
        wholeRows: wholeRows(),
        row: row === null ? null : { ...row, decidedAt: row.decidedAt?.getTime() },
        tags: vi.mocked(cacheTag).mock.calls.flat().sort(),
        life: vi.mocked(cacheLife).mock.calls.flat(),
      });
    } catch (e) {
      observe("record", String(e));
    }
  },
  check: (_h: string, t: readonly Observation[], expected: unknown) =>
    differs("record", "record", t[0]?.value, expected) ?? pass,
  calibrations: [
    {
      name: "lost salary",
      law: "record",
      history: { enumerated: 2 },
      corrupt: (trace) =>
        trace.map((o) => {
          const value = o.value as { row: object };
          return { ...o, value: { ...value, row: { ...value.row, decisionSalary: null } } };
        }),
    },
  ],
});
