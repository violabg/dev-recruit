import {
  POC_USER_SELECT,
  resolvePocUser,
} from "@/lib/services/poc-identity";
import { beforeEach, describe, expect, it, vi } from "vitest";

const selected = {
  id: "u-1",
  name: "Anna Conti",
  email: "anna.conti@example.com",
  actor: "owner",
  role: "user",
  banned: false,
  emailVerified: true,
  image: null,
};

const fallback = {
  id: "u-signed",
  name: "Marco Rossi",
  email: "marco.rossi@example.com",
  actor: "interviewer",
  role: "user",
  banned: false,
  emailVerified: true,
  image: null,
};

function client(findUnique = vi.fn(), findFirst = vi.fn()) {
  return { user: { findUnique, findFirst } };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("resolvePocUser", () => {
  it("returns the selected user when it is active", async () => {
    const findUnique = vi.fn().mockResolvedValue(selected);
    const findFirst = vi.fn();
    const db = client(findUnique, findFirst);

    const result = await resolvePocUser(db as any, "u-1", fallback as any);

    expect(result).toEqual(selected);
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "u-1" },
      select: POC_USER_SELECT,
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("falls back to the signed-in user when the selected one is banned", async () => {
    const findUnique = vi
      .fn()
      .mockResolvedValue({ ...selected, banned: true });
    const findFirst = vi.fn();
    const db = client(findUnique, findFirst);

    const result = await resolvePocUser(db as any, "u-1", fallback as any);

    expect(result).toEqual(fallback);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("falls back to the signed-in user when the selected one does not exist", async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const db = client(findUnique);

    const result = await resolvePocUser(db as any, "missing", fallback as any);

    expect(result).toEqual(fallback);
  });

  it("returns the signed-in user when there is no cookie", async () => {
    const findUnique = vi.fn();
    const db = client(findUnique);

    const result = await resolvePocUser(db as any, undefined, fallback as any);

    expect(result).toEqual(fallback);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("exports the select of the acting user", () => {
    expect(POC_USER_SELECT).toEqual({
      id: true,
      name: true,
      email: true,
      actor: true,
      role: true,
      banned: true,
      emailVerified: true,
      image: true,
    });
  });
});
