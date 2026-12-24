import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
const prismaMock = vi.hoisted(() => ({
  application: { findMany: vi.fn(), findUnique: vi.fn(), fields: { stageChangedAt: "stageChangedAt" } },
  candidate: { findUnique: vi.fn() },
  phaseSession: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

import { getCandidateNotifiedAt, getFollowUps, getProposedResume } from "@/lib/data/follow-ups";
import { findInterviewerOverlaps } from "@/lib/data/interviewer-overlaps";

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 10));

beforeEach(() => vi.clearAllMocks());

describe("getFollowUps", () => {
  it("lists closed applications to tell and one row per candidate with a new CV", async () => {
    const row = (id: string, candidateId: string) => ({
      id,
      stageChangedAt: day(1),
      candidate: { id: candidateId, firstName: "Elena", lastName: "Ricci", proposedResumeAt: day(2) },
      position: { title: "Dev" },
    });
    prismaMock.application.findMany
      .mockResolvedValueOnce([row("a1", "c1")])
      .mockResolvedValueOnce([row("a2", "c2"), row("a3", "c2")]);
    const common = { candidateName: "Elena Ricci", positionTitle: "Dev" };
    expect(await getFollowUps("anna")).toEqual({
      candidatesToNotify: [{ applicationId: "a1", ...common, closedAt: day(1) }],
      resumesToReview: [{ applicationId: "a2", ...common, receivedAt: day(2) }],
    });
  });
});

describe("getCandidateNotifiedAt", () => {
  it("does not count a notice older than the closure", async () => {
    prismaMock.application.findUnique.mockResolvedValueOnce({ candidateNotifiedAt: day(3), stageChangedAt: day(2) });
    expect(await getCandidateNotifiedAt("a1", "c1")).toEqual(day(3));
    prismaMock.application.findUnique.mockResolvedValueOnce({ candidateNotifiedAt: day(3), stageChangedAt: day(4) });
    expect(await getCandidateNotifiedAt("a1", "c1")).toBeNull();
    prismaMock.application.findUnique.mockResolvedValueOnce({ candidateNotifiedAt: null, stageChangedAt: day(4) });
    expect(await getCandidateNotifiedAt("a1", "c1")).toBeNull();
  });
});

describe("getProposedResume", () => {
  it("returns the waiting CV, or null", async () => {
    prismaMock.candidate.findUnique.mockResolvedValueOnce({ proposedResumeUrl: "c1/new.pdf", proposedResumeAt: day(2) });
    expect(await getProposedResume("c1")).toEqual({ url: "c1/new.pdf", receivedAt: day(2) });
    prismaMock.candidate.findUnique.mockResolvedValueOnce({ proposedResumeUrl: null, proposedResumeAt: null });
    expect(await getProposedResume("c1")).toBeNull();
  });
});

describe("findInterviewerOverlaps", () => {
  const session = (id: string, hour: number, durationMinutes: number) => ({
    id,
    scheduledAt: new Date(Date.UTC(2026, 11, 28, hour)),
    durationMinutes,
    interviewers: [{ userId: "marco", user: { name: "Marco Neri" } }],
  });

  it("keeps the sessions that share some time, not the ones that end as it starts", async () => {
    // Planned 10:00-11:00: 8:00 for 150 minutes runs into it, 9:00 for 60 ends exactly then
    prismaMock.phaseSession.findMany.mockResolvedValue([session("s1", 8, 150), session("s2", 9, 60)]);
    const overlaps = await findInterviewerOverlaps({
      scheduledAt: "2026-12-28T10:00:00.000Z",
      durationMinutes: 60,
      interviewerIds: ["marco"],
      sessionId: "me",
    });
    expect(overlaps).toEqual([
      { key: "s1-marco", sessionId: "s1", name: "Marco Neri", scheduledAt: new Date(Date.UTC(2026, 11, 28, 8)), endsAt: new Date(Date.UTC(2026, 11, 28, 10, 30)) },
    ]);
    // The end is excluded and the session itself never counts
    expect(prismaMock.phaseSession.findMany.mock.calls[0]![0].where).toMatchObject({
      id: { not: "me" },
      scheduledAt: { gt: new Date("2026-12-28T02:00:00.000Z"), lt: new Date("2026-12-28T11:00:00.000Z") },
    });
  });
});
