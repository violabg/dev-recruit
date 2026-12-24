import {
  getExerciseById,
  getExerciseData,
  getExercisePickerOptions,
  getExercises,
  getRecentExerciseIds,
  mapExerciseFromPrisma,
} from "@/lib/data/exercises";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { CacheTags } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { describe, expect, it } from "vitest";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

describe("exercises data layer", () => {
  it("mapExerciseFromPrisma maps exercise correctly", () => {
    const rec: any = {
      id: "q1",
      title: "T",
      createdAt: new Date(),
      positionId: "p1",
      position: { id: "p1", title: "P", experienceLevel: "junior" },
      timeLimit: 10,
      exerciseQuestions: [
        { question: { id: "qq1", keywords: [], options: [] } },
      ],
    };
    const mapped = mapExerciseFromPrisma(rec as any);
    expect(mapped.id).toBe("q1");
    expect(mapped.questionCount).toBe(1);
  });

  it("getExercises returns paginated list and handles uniqueLevels", async () => {
    (prisma.exercise.findMany as any).mockResolvedValueOnce([]);
    (prisma.exercise.count as any).mockResolvedValueOnce(0);
    (prisma.position.findMany as any).mockResolvedValueOnce([
      { experienceLevel: "mid" },
    ]);
    const res = await getExercises({
      search: "",
      sort: "newest",
      filter: "all",
      page: 1,
      pageSize: 10,
    });
    expect(res.exercises).toEqual([]);
    expect(res.uniqueLevels).toContain("mid");
  });

  it("getExerciseData returns null for non-existent exercise", async () => {
    (prisma.exercise.findUnique as any).mockResolvedValueOnce(null);
    expect(await getExerciseData("x")).toBeNull();
  });

  it("getExerciseById returns exercise detail", async () => {
    (prisma.exercise.findUnique as any).mockResolvedValueOnce({
      id: "q2",
      position: {
        id: "p",
        title: "P",
        experienceLevel: "mid",
        skills: [],
        description: null,
      },
      exerciseQuestions: [],
      createdAt: new Date(),
    });
    const result = await getExerciseById("q2");
    expect(result).not.toBeNull();
    expect(result?.id).toBe("q2");
  });

  it("getRecentExerciseIds returns recent exercise IDs", async () => {
    (prisma.exercise.findMany as any).mockResolvedValueOnce([{ id: "rq1" }]);
    expect(await getRecentExerciseIds(1)).toEqual(["rq1"]);
  });
});

describe("getExercisePickerOptions", () => {
  const createdAt = new Date("2026-02-01T00:00:00Z");
  const typeLink = (type: string) => ({ question: { type } });

  it("maps every exercise to a light option with count and distinct types in enum order", async () => {
    (prisma.exercise.findMany as any).mockResolvedValueOnce([
      {
        id: "q1",
        title: "Exercise React",
        timeLimit: 30,
        createdAt,
        position: {
          id: "p1",
          title: "Frontend",
          experienceLevel: "senior",
          status: "closed",
        },
        exerciseQuestions: [
          typeLink("code_snippet"),
          typeLink("multiple_choice"),
          typeLink("code_snippet"),
        ],
      },
      {
        id: "q2",
        title: "Vuoto",
        timeLimit: null,
        createdAt,
        position: {
          id: "p2",
          title: "Backend",
          experienceLevel: "junior",
          status: "draft",
        },
        exerciseQuestions: [],
      },
    ]);

    expect(await getExercisePickerOptions()).toEqual([
      {
        id: "q1",
        title: "Exercise React",
        timeLimit: 30,
        createdAt,
        questionCount: 3,
        questionTypes: ["multiple_choice", "code_snippet"],
        position: {
          id: "p1",
          title: "Frontend",
          experienceLevel: "senior",
          status: "closed",
        },
      },
      {
        id: "q2",
        title: "Vuoto",
        timeLimit: null,
        createdAt,
        questionCount: 0,
        questionTypes: [],
        position: {
          id: "p2",
          title: "Backend",
          experienceLevel: "junior",
          status: "draft",
        },
      },
    ]);
  });

  it("orders all four types by the enum", async () => {
    (prisma.exercise.findMany as any).mockResolvedValueOnce([
      {
        id: "q1",
        title: "Misto",
        timeLimit: null,
        createdAt,
        position: { id: "p1", title: "P", experienceLevel: "mid", status: "open" },
        exerciseQuestions: [
          typeLink("behavioral_scenario"),
          typeLink("code_snippet"),
          typeLink("open_question"),
          typeLink("multiple_choice"),
        ],
      },
    ]);

    const [option] = await getExercisePickerOptions();
    expect(option.questionTypes).toEqual([
      "multiple_choice",
      "open_question",
      "code_snippet",
      "behavioral_scenario",
    ]);
  });

  it("reads every exercise, newest first, with no filter by author or position", async () => {
    (prisma.exercise.findMany as any).mockResolvedValueOnce([]);

    await getExercisePickerOptions();

    const args = (prisma.exercise.findMany as any).mock.calls[0][0];
    expect(args).not.toHaveProperty("where");
    expect(args).toEqual({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        timeLimit: true,
        createdAt: true,
        position: {
          select: { id: true, title: true, experienceLevel: true, status: true },
        },
        exerciseQuestions: {
          select: { id: true, question: { select: { type: true } } },
        },
      },
    });
  });

  it("is cached for hours and tagged with exercises, questions and positions", async () => {
    (prisma.exercise.findMany as any).mockResolvedValueOnce([]);

    await getExercisePickerOptions();

    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(
      CacheTags.EXERCISES,
      CacheTags.QUESTIONS,
      CacheTags.POSITIONS,
    );
  });
});
