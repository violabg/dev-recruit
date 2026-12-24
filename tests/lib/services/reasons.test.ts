import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    reason: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  }),
}));

import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import {
  createReason,
  deleteReason,
  updateReason,
} from "@/lib/services/reasons";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const values = { label: "Fit/motivazione", order: 0, isActive: true };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createReason", () => {
  it("creates the reason and returns its id", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.reason.create).mockResolvedValueOnce({ id: "r-1" } as any);

    await expect(createReason(values)).resolves.toEqual({ reasonId: "r-1" });
    expect(prisma.reason.create).toHaveBeenCalledWith({ data: values });
  });

  it("refuses a duplicate label", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({
      id: "r-2",
    } as any);

    await expect(createReason(values)).rejects.toThrow(
      "Esiste già un motivo con questo nome",
    );
    expect(prisma.reason.create).not.toHaveBeenCalled();
  });
});

describe("updateReason", () => {
  it("refuses a missing reason", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce(null);

    await expect(updateReason("missing", values)).rejects.toThrow(
      "Motivo non trovato",
    );
    expect(prisma.reason.update).not.toHaveBeenCalled();
  });

  it("checks the label against the other reasons only", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({ id: "r-1" } as any);
    vi.mocked(prisma.reason.findFirst).mockResolvedValueOnce(null);

    await updateReason("r-1", values);

    expect(prisma.reason.findFirst).toHaveBeenCalledWith({
      where: { label: values.label, id: { not: "r-1" } },
      select: { id: true },
    });
    expect(prisma.reason.update).toHaveBeenCalledWith({
      where: { id: "r-1" },
      data: values,
    });
  });

  it("refuses the label of another reason", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({ id: "r-1" } as any);
    vi.mocked(prisma.reason.findFirst).mockResolvedValueOnce({ id: "r-2" } as any);

    await expect(updateReason("r-1", values)).rejects.toThrow(
      "Esiste già un motivo con questo nome",
    );
    expect(prisma.reason.update).not.toHaveBeenCalled();
  });
});

describe("deleteReason", () => {
  it("refuses a missing reason", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce(null);

    await expect(deleteReason("missing")).rejects.toThrow("Motivo non trovato");
    expect(prisma.reason.delete).not.toHaveBeenCalled();
  });

  it("deletes an existing reason", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({ id: "r-1" } as any);

    await deleteReason("r-1");

    expect(prisma.reason.delete).toHaveBeenCalledWith({ where: { id: "r-1" } });
  });
});
