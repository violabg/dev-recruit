import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    user: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() },
    session: { findMany: vi.fn(), groupBy: vi.fn() },
  }),
}));

vi.mock("@/lib/services/user-deletion", () => ({
  readUserDeletionSummary: vi.fn(),
}));

import {
  getSelectableUsers,
  getUserDeletionSummary,
  getUserDetail,
  getUserOptions,
  getUserSessions,
  getUsersActivity,
  getUsersPage,
} from "@/lib/data/users";
import { db as database } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { readUserDeletionSummary } from "@/lib/services/user-deletion";
import { cacheLife, cacheTag } from "next/cache";


/** What the mocked queries answer, and what they were asked */
const db = delegatesOf(database);

const now = new Date("2026-11-17T09:00:00.000Z");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getSelectableUsers", () => {
  it("lists active users with their actor, ordered by actor then name", async () => {
    const users = [
      { id: "u1", name: "Anna Conti", actor: "owner" },
      { id: "u2", name: "Marco Rossi", actor: "interviewer" },
    ];
    db.user.findMany.mockResolvedValueOnce(users);

    expect(await getSelectableUsers()).toEqual(users);
    expect(cacheLife).toHaveBeenCalledWith("minutes");
    expect(cacheTag).toHaveBeenCalledWith("users");
    expect(db.user.findMany).toHaveBeenCalledWith({
      where: { banned: false },
      orderBy: [{ actor: "asc" }, { name: "asc" }],
      select: { id: true, name: true, actor: true },
    });
  });
});

describe("getUserOptions", () => {
  it("returns non-banned users by name, cached for minutes and tagged users", async () => {
    const users = [
      { id: "u1", name: "Anna", email: "anna@example.com" },
      { id: "u2", name: "Luca", email: "luca@example.com" },
    ];
    db.user.findMany.mockResolvedValueOnce(users);

    expect(await getUserOptions()).toEqual(users);
    expect(cacheLife).toHaveBeenCalledWith("minutes");
    expect(cacheTag).toHaveBeenCalledWith("users");
    expect(db.user.findMany).toHaveBeenCalledWith({
      where: { banned: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    });
  });
});

describe("getUsersPage", () => {
  it("searches name or email, paginates and lists the actor", async () => {
    db.user.findMany.mockResolvedValueOnce([
      {
        id: "u1",
        name: "Anna",
        email: "anna@example.com",
        actor: "admin",
        banned: null,
        createdAt: now,
      },
    ]);
    db.user.count.mockResolvedValueOnce(25);

    const result = await getUsersPage({ search: "  ann  ", page: 2, pageSize: 10 });

    expect(cacheLife).toHaveBeenCalledWith("minutes");
    expect(cacheTag).toHaveBeenCalledWith("users");
    expect(db.user.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { name: { contains: "ann", mode: "insensitive" } },
          { email: { contains: "ann", mode: "insensitive" } },
        ],
      },
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
      skip: 10,
      take: 10,
      select: {
        id: true,
        name: true,
        email: true,
        actor: true,
        banned: true,
        createdAt: true,
      },
    });
    expect(result).toMatchObject({
      totalCount: 25,
      currentPage: 2,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
    expect(result.users[0]).toMatchObject({ actor: "admin", banned: false });
  });

  it("lists every user without a search term", async () => {
    db.user.findMany.mockResolvedValueOnce([]);
    db.user.count.mockResolvedValueOnce(0);

    const result = await getUsersPage();

    expect(db.user.count).toHaveBeenCalledWith({});
    expect(result).toMatchObject({
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });

  it("filters by actor when one is chosen", async () => {
    db.user.findMany.mockResolvedValueOnce([]);
    db.user.count.mockResolvedValueOnce(0);

    await getUsersPage({ actor: "owner" });

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { actor: "owner" } }),
    );
    expect(db.user.count).toHaveBeenCalledWith({ where: { actor: "owner" } });
  });

  it("does not filter by actor for 'all'", async () => {
    db.user.findMany.mockResolvedValueOnce([]);
    db.user.count.mockResolvedValueOnce(0);

    await getUsersPage({ actor: "all" });

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.not.objectContaining({ where: expect.anything() }),
    );
  });
});

describe("getUserDetail", () => {
  it("returns null when the user does not exist", async () => {
    db.user.findUnique.mockResolvedValueOnce(null);

    expect(await getUserDetail("missing")).toBeNull();
    expect(cacheTag).toHaveBeenCalledWith("users");
  });

  it("returns the user with the actor and banned as a boolean", async () => {
    db.user.findUnique.mockResolvedValueOnce({
      id: "u1",
      name: "Anna",
      email: "anna@example.com",
      actor: "admin",
      jobTitle: "Tech Lead",
      department: "Engineering",
      banned: null,
      createdAt: now,
      firstName: "Anna",
      lastName: "Rossi",
      banReason: null,
    });

    const detail = await getUserDetail("u1");

    expect(detail).toMatchObject({
      actor: "admin",
      banned: false,
      jobTitle: "Tech Lead",
      department: "Engineering",
    });
    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { id: "u1" },
      select: {
        id: true,
        name: true,
        email: true,
        actor: true,
        jobTitle: true,
        department: true,
        banned: true,
        createdAt: true,
        firstName: true,
        lastName: true,
        banReason: true,
      },
    });
  });
});

describe("getUsersActivity", () => {
  it("returns no entry and no cache for an empty list", async () => {
    expect(await getUsersActivity([])).toEqual({});
    expect(cacheLife).not.toHaveBeenCalled();
    expect(db.user.findMany).not.toHaveBeenCalled();
  });

  it("counts only non-expired sessions and defaults the missing ids", async () => {
    const lastLoginAt = new Date("2026-11-16T08:00:00.000Z");
    db.user.findMany.mockResolvedValueOnce([{ id: "u1", lastLoginAt }]);
    db.session.groupBy.mockResolvedValueOnce([
      { userId: "u1", _count: { _all: 2 } },
    ]);

    const activity = await getUsersActivity(["u1", "u2"], now);

    expect(cacheLife).not.toHaveBeenCalled();
    expect(db.session.groupBy).toHaveBeenCalledWith({
      by: ["userId"],
      where: { userId: { in: ["u1", "u2"] }, expiresAt: { gt: now } },
      _count: { _all: true },
    });
    expect(activity).toEqual({
      u1: { lastLoginAt, activeSessions: 2 },
      u2: { lastLoginAt: null, activeSessions: 0 },
    });
  });
});

describe("getUserSessions", () => {
  it("reads only non-expired sessions, newest first, without the token", async () => {
    const rows = [
      {
        id: "s1",
        createdAt: now,
        updatedAt: now,
        expiresAt: now,
        ipAddress: null,
        userAgent: null,
      },
    ];
    db.session.findMany.mockResolvedValueOnce(rows);

    expect(await getUserSessions("u1", now)).toEqual(rows);
    expect(cacheLife).not.toHaveBeenCalled();

    const args = db.session.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ userId: "u1", expiresAt: { gt: now } });
    expect(args.orderBy).toEqual({ createdAt: "desc" });
    expect(args.select).not.toHaveProperty("token");
    expect(args.select.id).toBe(true);
  });
});

describe("getUserDeletionSummary", () => {
  it("delegates live counts to readUserDeletionSummary without caching", async () => {
    const summary = {
      interviewRefs: {
        phaseInterviewers: 0,
        sessionInterviewers: 0,
        sessionFeedbacks: 0,
      },
      transferableRefs: {
        ownedPositions: 1,
        positions: 1,
        candidates: 2,
        exercises: 3,
        questions: 4,
        evaluations: 5,
      },
      totalInterviewRefs: 0,
      totalTransferableRefs: 16,
    };
    vi.mocked(readUserDeletionSummary).mockResolvedValueOnce(summary);

    await expect(getUserDeletionSummary("u-1")).resolves.toEqual(summary);
    expect(readUserDeletionSummary).toHaveBeenCalledWith(database, "u-1");
    expect(cacheLife).not.toHaveBeenCalled();
  });
});
