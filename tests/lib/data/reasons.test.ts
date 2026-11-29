vi.mock("@/lib/prisma", () => ({
  default: {
    reason: { findMany: vi.fn(), findUnique: vi.fn() },
  },
}));

import { getReasonById, getReasons } from "@/lib/data/reasons";
import prisma from "@/lib/prisma";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = prisma as any;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getReasons", () => {
  it("lists every reason by order then label, cached for hours", async () => {
    const rows = [
      { id: "r1", label: "Fit/motivazione", order: 0, isActive: true },
      { id: "r2", label: "Altro", order: 1, isActive: true },
    ];
    db.reason.findMany.mockResolvedValueOnce(rows);

    expect(await getReasons()).toEqual(rows);
    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(CacheTags.REASONS);
    expect(db.reason.findMany).toHaveBeenCalledWith({
      orderBy: [{ order: "asc" }, { label: "asc" }],
      select: { id: true, label: true, order: true, isActive: true },
    });
  });
});

describe("getReasonById", () => {
  it("reads one reason and tags its entity", async () => {
    const row = { id: "r1", label: "Altro", order: 3, isActive: false };
    db.reason.findUnique.mockResolvedValueOnce(row);

    expect(await getReasonById("r1")).toEqual(row);
    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(
      CacheTags.REASONS,
      entityTag.reason("r1"),
    );
    expect(db.reason.findUnique).toHaveBeenCalledWith({
      where: { id: "r1" },
      select: { id: true, label: true, order: true, isActive: true },
    });
  });

  it("returns null for a missing reason", async () => {
    db.reason.findUnique.mockResolvedValueOnce(null);

    expect(await getReasonById("missing")).toBeNull();
  });
});
