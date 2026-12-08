import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  candidate: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    count: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ default: prismaMock }));

import {
  getCandidatePickerOptions,
  getCandidatesByPosition,
  getCandidateWithDetails,
  getCandidatesCount,
  getFilteredCandidates,
} from "@/lib/data/candidates";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getFilteredCandidates", () => {
  it("applies the stage and the position to the same application", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([]);
    prismaMock.candidate.count.mockResolvedValue(0);

    await getFilteredCandidates({
      stage: "in_phases",
      positionId: "pos-1",
      search: "elena",
    });

    const { where } = prismaMock.candidate.findMany.mock.calls[0][0];
    expect(where.applications).toEqual({
      some: { stage: "in_phases", positionId: "pos-1" },
    });
    expect(where.OR).toEqual([
      { firstName: { contains: "elena", mode: "insensitive" } },
      { lastName: { contains: "elena", mode: "insensitive" } },
      { email: { contains: "elena", mode: "insensitive" } },
    ]);
  });

  it("ignores an unknown stage and the all filter", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([]);
    prismaMock.candidate.count.mockResolvedValue(0);

    await getFilteredCandidates({ stage: "withdrawn", positionId: "all" });

    expect(prismaMock.candidate.findMany.mock.calls[0][0].where).toEqual({});
  });

  it("joins the applications with their phases and the exercise attempts", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([]);
    prismaMock.candidate.count.mockResolvedValue(0);

    await getFilteredCandidates();

    const include = prismaMock.candidate.findMany.mock.calls[0][0].include;
    expect(include.applications.include.position.select).toEqual({
      id: true,
      title: true,
      experienceLevel: true,
      status: true,
      owner: { select: { id: true, name: true } },
    });
    expect(include.applications.include.phases.select).toEqual({
      positionPhaseId: true,
      status: true,
      positionPhase: { select: { name: true, order: true } },
    });
    expect(include.applications.include.applicationPhases).toBeUndefined();
    expect(include.exerciseAttempts.select).toEqual({
      id: true,
      status: true,
      createdAt: true,
    });
  });

  it("orders the applications by recent activity", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([]);
    prismaMock.candidate.count.mockResolvedValue(0);

    await getFilteredCandidates();

    const include = prismaMock.candidate.findMany.mock.calls[0][0].include;
    expect(include.applications.orderBy).toEqual({ stageChangedAt: "desc" });
  });

  it("paginates and normalizes an invalid page", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([]);
    prismaMock.candidate.count.mockResolvedValue(0);

    const result = await getFilteredCandidates({ page: 0, pageSize: -1 });

    expect(prismaMock.candidate.findMany.mock.calls[0][0]).toMatchObject({
      skip: 0,
      take: DEFAULT_PAGE_SIZE,
    });
    expect(result).toMatchObject({
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });

  it("sorts by name or oldest", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([]);
    prismaMock.candidate.count.mockResolvedValue(0);

    await getFilteredCandidates({ sort: "name" });
    expect(prismaMock.candidate.findMany.mock.calls[0][0].orderBy).toEqual({
      lastName: "asc",
    });

    await getFilteredCandidates({ sort: "oldest" });
    expect(prismaMock.candidate.findMany.mock.calls[1][0].orderBy).toEqual({
      createdAt: "asc",
    });
  });
});

describe("getCandidatesByPosition", () => {
  it("reads the candidates with an application on the position", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([]);
    await getCandidatesByPosition("pos-1");
    expect(prismaMock.candidate.findMany).toHaveBeenCalledWith({
      where: { applications: { some: { positionId: "pos-1" } } },
      orderBy: { createdAt: "desc" },
    });
  });
});

describe("getCandidateWithDetails", () => {
  it("returns the candidate or null, with the latest exercise attempts first", async () => {
    prismaMock.candidate.findFirst.mockResolvedValue(null);
    expect(await getCandidateWithDetails("cand-1")).toBeNull();
    expect(prismaMock.candidate.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "cand-1" },
        include: expect.objectContaining({
          exerciseAttempts: expect.objectContaining({
            orderBy: { createdAt: "desc" },
          }),
        }),
      }),
    );
  });
});

describe("getCandidatesCount", () => {
  it("counts every candidate", async () => {
    prismaMock.candidate.count.mockResolvedValue(12);
    expect(await getCandidatesCount()).toBe(12);
  });
});

describe("getCandidatePickerOptions", () => {
  it("returns the candidates with their applications and position titles", async () => {
    prismaMock.candidate.findMany.mockResolvedValue([
      {
        id: "cand-1",
        firstName: "Elena",
        lastName: "Ricci",
        email: "elena@example.com",
        doNotContact: false,
        createdAt: new Date("2026-11-01T10:00:00.000Z"),
        applications: [
          {
            positionId: "pos-1",
            stage: "in_phases",
            position: { title: "Backend" },
          },
        ],
      },
    ]);

    const result = await getCandidatePickerOptions();

    expect(result).toEqual([
      {
        id: "cand-1",
        firstName: "Elena",
        lastName: "Ricci",
        email: "elena@example.com",
        doNotContact: false,
        createdAt: new Date("2026-11-01T10:00:00.000Z"),
        applications: [
          { positionId: "pos-1", stage: "in_phases", positionTitle: "Backend" },
        ],
      },
    ]);
  });
});
