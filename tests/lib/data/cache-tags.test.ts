import { cacheTag } from "next/cache";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Which detail pages one change expires: the tags each cached read declares,
// against the tags each invalidation plan expires.

const { position, included } = vi.hoisted(() => {
  const position = {
    id: "p",
    title: "Dev",
    ownerId: "owner",
    experienceLevel: "senior",
    skills: [],
    status: "open",
  };
  const links = [{ questionId: "q", question: { id: "q", type: "open_question", question: "?", keywords: [], options: [] } }];
  const exercise = { id: "ex", title: "Test", positionId: "p", timeLimit: 20, createdAt: new Date(1), position, exerciseQuestions: links };

  /** The rows read with `include`, which the in-memory client does not answer */
  const included: Record<string, unknown> = {
    position,
    exercise,
    candidate: { id: "c", applications: [{ positionId: "p" }], exerciseAttempts: [{ id: "att" }] },
    preset: { id: "pre" },
    pathTemplate: { id: "tpl" },
  };
  return { position, included };
});

vi.mock("@/lib/db", async () => {
  const { databaseOver } = await import("../../mocks/memory-db");
  const { memoryPrisma } = await import("../../mocks/memory-prisma");
  const client = memoryPrisma.client as unknown as Record<string, object>;
  return {
    db: databaseOver(
      new Proxy(client, {
        get(target, model: string) {
          if (!(model in included)) return target[model];
          const read = async () => included[model];
          return { ...target[model], findFirst: read, findUnique: read };
        },
      }),
    ),
  };
});

import {
  getApplicationDetail,
  getCandidateApplicationPositionIds,
  getFinalDecisionPage,
} from "@/lib/data/applications";
import { getCandidateWithDetails } from "@/lib/data/candidates";
import { getExerciseById, getExerciseData } from "@/lib/data/exercises";
import { getPathTemplateById } from "@/lib/data/path-templates";
import { getPhasePreparation } from "@/lib/data/phase-preparations";
import { getPositionPhases } from "@/lib/data/position-phases";
import { getPositionById, getPublicPositionById } from "@/lib/data/positions";
import { getPresetData } from "@/lib/data/presets";
import { getReasonById } from "@/lib/data/reasons";
import { getSchedulingData, getSessionPreparation } from "@/lib/data/sessions";
import {
  applicationProgressPlan,
  candidatePlan,
  evaluationPlan,
  exerciseAttemptPlan,
  exercisePlan,
  pathTemplatePlan,
  phasePreparationPlan,
  positionPhasePlan,
  positionPlan,
  presetPlan,
  questionPlan,
  reasonPlan,
  sessionFeedbackPlan,
  sessionPlan,
  type InvalidationPlan,
} from "@/lib/utils/cache-utils";
import { memoryPrisma } from "../../mocks/memory-prisma";

const details = {
  position: () => getPositionById("p"),
  publicPosition: () => getPublicPositionById("p"),
  phases: () => getPositionPhases("p"),
  preparation: () => getPhasePreparation("f"),
  exercise: () => getExerciseById("ex"),
  exerciseEdit: () => getExerciseData("ex"),
  candidate: () => getCandidateWithDetails("c"),
  candidatePositions: () => getCandidateApplicationPositionIds("c"),
  application: () => getApplicationDetail("a"),
  decision: () => getFinalDecisionPage("a"),
  scheduling: () => getSchedulingData("ap"),
  session: () => getSessionPreparation("s"),
  reason: () => getReasonById("r"),
  preset: () => getPresetData("pre"),
  pathTemplate: () => getPathTemplateById("tpl"),
};
type Detail = keyof typeof details;

const tagsOf = {} as Record<Detail, string[]>;

async function tagsDeclaredBy(read: () => Promise<unknown>) {
  vi.mocked(cacheTag).mockClear();
  const value = await read();
  return { value, tags: vi.mocked(cacheTag).mock.calls.flat() };
}

beforeAll(async () => {
  memoryPrisma.load({
    user: [{ id: "owner", name: "Anna" }],
    reason: [{ id: "r", label: "Altro" }],
    position: [position],
    positionPhase: [{ id: "f", positionId: "p", order: 1, name: "Tech", type: "technical" }],
    candidate: [{ id: "c", firstName: "Ada", lastName: "Neri" }],
    application: [{ id: "a", candidateId: "c", positionId: "p", stage: "in_phases" }],
    applicationPhase: [{ id: "ap", applicationId: "a", positionPhaseId: "f", status: "session_planned" }],
    phaseSession: [{ id: "s", applicationPhaseId: "ap", status: "scheduled", scheduledAt: new Date(1) }],
    exercise: [{ id: "ex", positionId: "p", positionPhaseId: "f", title: "Test", timeLimit: 20 }],
    exerciseAttempt: [{ id: "att", exerciseId: "ex", phaseSessionId: "s", status: "completed" }],
  });
  for (const name of Object.keys(details) as Detail[]) {
    const { value, tags } = await tagsDeclaredBy(details[name]);
    expect(value, name).toBeTruthy();
    tagsOf[name] = tags;
  }
});

const expiredBy = (plan: InvalidationPlan) =>
  (Object.keys(details) as Detail[]).filter((name) =>
    tagsOf[name].some((tag) => plan.includes(tag)),
  );

const OF_CANDIDATE: Detail[] = [
  "candidate",
  "candidatePositions",
  "application",
  "decision",
  "scheduling",
  "session",
];
const OF_POSITION: Detail[] = [
  "position",
  "publicPosition",
  "phases",
  "preparation",
  "exercise",
  "exerciseEdit",
  "candidate",
  "application",
  "decision",
  "scheduling",
  "session",
];

describe("the details a change expires", () => {
  it.each<[string, InvalidationPlan, Detail[]]>([
    ["candidate", candidatePlan({ candidateId: "c" }), OF_CANDIDATE],
    ["application progress", applicationProgressPlan({ candidateId: "c", applicationPhaseId: "ap" }), OF_CANDIDATE],
    ["session", sessionPlan({ candidateId: "c", applicationPhaseId: "ap", sessionId: "s" }), OF_CANDIDATE],
    ["feedback", sessionFeedbackPlan({ candidateId: "c", applicationPhaseId: "ap" }), OF_CANDIDATE],
    ["position", positionPlan("p"), OF_POSITION],
    ["phase of the position", positionPhasePlan("p", "f"), OF_POSITION],
    ["phase preparation", phasePreparationPlan("p", "f"), OF_POSITION],
    ["exercise", exercisePlan({ exerciseId: "ex", positionId: "p" }), OF_POSITION],
    ["question removed from the exercise", exercisePlan({ exerciseId: "ex" }), ["exercise", "exerciseEdit", "session"]],
    ["question", questionPlan({ questionId: "q" }), ["exercise", "exerciseEdit"]],
    ["exercise attempt", exerciseAttemptPlan({ exerciseAttemptId: "att" }), ["candidate", "application", "decision"]],
    ["evaluation of the attempt", evaluationPlan({ exerciseAttemptId: "att" }), ["application", "decision"]],
    ["reason", reasonPlan("r"), ["application", "decision", "reason"]],
    ["preset", presetPlan(["pre"]), ["preset"]],
    ["path template", pathTemplatePlan("tpl"), ["pathTemplate"]],
  ])("%s", (_change, plan, expected) => {
    expect(expiredBy(plan).sort()).toEqual([...expected].sort());
  });

  it.each<[string, InvalidationPlan]>([
    ["candidate", candidatePlan({ candidateId: "other", deleted: true })],
    ["application progress", applicationProgressPlan({ candidateId: "other", applicationPhaseId: "other", deleted: true })],
    ["session", sessionPlan({ candidateId: "other", applicationPhaseId: "other", sessionId: "other", deleted: true, exerciseAttemptId: "other" })],
    ["feedback", sessionFeedbackPlan({ candidateId: "other", applicationPhaseId: "other" })],
    ["position", positionPlan("other", { deleted: true })],
    ["phase", positionPhasePlan("other", "other", { deleted: true })],
    ["phase preparation", phasePreparationPlan("other", "other")],
    ["exercise", exercisePlan({ exerciseId: "other", positionId: "other", deleted: true })],
    ["question", questionPlan({ questionId: "other", exerciseId: "other" })],
    ["exercise attempt", exerciseAttemptPlan({ exerciseAttemptId: "other", deleted: true })],
    ["evaluation", evaluationPlan({ exerciseAttemptId: "other", candidateId: "other" })],
    ["preset", presetPlan(["other"])],
    ["path template", pathTemplatePlan("other")],
  ])("another %s expires none of them", (_change, plan) => {
    expect(expiredBy(plan)).toEqual([]);
  });
});

describe("a detail that does not exist", () => {
  // The undo of a correction can bring the row back with the same id
  it.each<[string, () => Promise<unknown>, InvalidationPlan]>([
    ["application", () => getApplicationDetail("gone"), candidatePlan({ candidateId: "c" })],
    ["session", () => getSessionPreparation("gone"), sessionPlan({ candidateId: "c" })],
    ["application phase", () => getSchedulingData("gone"), applicationProgressPlan({ candidateId: "c" })],
  ])("expires with the next change to an %s", async (_row, read, plan) => {
    const { value, tags } = await tagsDeclaredBy(read);
    expect(value).toBeNull();
    expect(tags.some((tag) => plan.includes(tag))).toBe(true);
  });
});
