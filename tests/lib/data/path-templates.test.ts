vi.mock("@/lib/prisma", () => ({
  default: {
    pathTemplate: { findMany: vi.fn(), findUnique: vi.fn() },
  },
}));

import {
  getPathTemplateById,
  getPathTemplates,
} from "@/lib/data/path-templates";
import prisma from "@/lib/prisma";
import { CacheTags, entityTag } from "@/lib/utils/cache-utils";
import { cacheLife, cacheTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = prisma as any;

beforeEach(() => {
  vi.clearAllMocks();
});

const row = {
  id: "t1",
  name: "Standard dev",
  description: null,
  phases: [
    { id: "ph1", name: "Conoscitivo", type: "screening", order: 0 },
    { id: "ph2", name: "Tecnico", type: "technical", order: 1 },
  ],
};

const select = {
  id: true,
  name: true,
  description: true,
  phases: {
    orderBy: { order: "asc" },
    select: { id: true, name: true, type: true, order: true },
  },
};

describe("getPathTemplates", () => {
  it("lists the templates by name with their ordered phases", async () => {
    db.pathTemplate.findMany.mockResolvedValueOnce([row]);

    expect(await getPathTemplates()).toEqual([row]);
    expect(cacheLife).toHaveBeenCalledWith("hours");
    expect(cacheTag).toHaveBeenCalledWith(CacheTags.PATH_TEMPLATES);
    expect(db.pathTemplate.findMany).toHaveBeenCalledWith({
      orderBy: { name: "asc" },
      select,
    });
  });
});

describe("getPathTemplateById", () => {
  it("reads one template and tags its entity", async () => {
    db.pathTemplate.findUnique.mockResolvedValueOnce(row);

    expect(await getPathTemplateById("t1")).toEqual(row);
    expect(cacheTag).toHaveBeenCalledWith(
      CacheTags.PATH_TEMPLATES,
      entityTag.pathTemplate("t1"),
    );
    expect(db.pathTemplate.findUnique).toHaveBeenCalledWith({
      where: { id: "t1" },
      select,
    });
  });

  it("returns null for a missing template", async () => {
    db.pathTemplate.findUnique.mockResolvedValueOnce(null);

    expect(await getPathTemplateById("missing")).toBeNull();
  });
});
