import { POC_USER_FIELDS, resolvePocUser } from "@/lib/services/poc-identity";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { databaseOver } from "@/tests/mocks/memory-db";

const selected = {
  id: "u-1",
  name: "Anna Conti",
  email: "anna.conti@spindox.it",
  actor: "owner",
  role: "user",
  banned: false,
  emailVerified: true,
  image: null,
};

const adminFallback = {
  id: "u-admin",
  name: "Paolo Admin",
  email: "paolo@spindox.it",
  actor: "admin",
  role: "admin",
  banned: false,
  emailVerified: true,
  image: null,
};

const ownerFallback = {
  ...adminFallback,
  id: "u-owner",
  actor: "owner",
  role: "user",
};

const interviewerFallback = {
  ...adminFallback,
  id: "u-interviewer",
  actor: "interviewer",
  role: "user",
};

function client(findUnique = vi.fn(), findFirst = vi.fn()) {
  return { user: { findUnique, findFirst } };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("resolvePocUser", () => {
  it("returns the selected user when a real admin switches to an active target", async () => {
    const findUnique = vi.fn().mockResolvedValue(selected);
    const findFirst = vi.fn();
    const db = client(findUnique, findFirst);

    const result = await resolvePocUser(
      databaseOver(db),
      "u-1",
      adminFallback as any,
    );

    expect(result).toEqual(selected);
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "u-1" },
      select: Object.fromEntries(POC_USER_FIELDS.map((field) => [field, true])),
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("ignores the cookie for an owner without querying the database", async () => {
    const findUnique = vi.fn();
    const db = client(findUnique);

    const result = await resolvePocUser(
      databaseOver(db),
      "u-1",
      ownerFallback as any,
    );

    expect(result).toEqual(ownerFallback);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("ignores the cookie for an interviewer without querying the database", async () => {
    const findUnique = vi.fn();
    const db = client(findUnique);

    const result = await resolvePocUser(
      databaseOver(db),
      "u-1",
      interviewerFallback as any,
    );

    expect(result).toEqual(interviewerFallback);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("falls back to the signed-in admin when the selected user is banned", async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValue({ ...selected, banned: true });
    const findFirst = vi.fn();
    const db = client(findUnique, findFirst);

    const result = await resolvePocUser(
      databaseOver(db),
      "u-1",
      adminFallback as any,
    );

    expect(result).toEqual(adminFallback);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("falls back to the signed-in admin when the selected user does not exist", async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const db = client(findUnique);

    const result = await resolvePocUser(
      databaseOver(db),
      "missing",
      adminFallback as any,
    );

    expect(result).toEqual(adminFallback);
  });

  it("returns the signed-in admin when there is no cookie", async () => {
    const findUnique = vi.fn();
    const db = client(findUnique);

    const result = await resolvePocUser(
      databaseOver(db),
      undefined,
      adminFallback as any,
    );

    expect(result).toEqual(adminFallback);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("exports the fields of the acting user", () => {
    expect(POC_USER_FIELDS).toEqual([
      "id",
      "name",
      "email",
      "actor",
      "role",
      "banned",
      "emailVerified",
      "image",
    ]);
  });
});
