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

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidateReasonCache: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

vi.mock("@/lib/services/logger", () => ({
  logger: { error: vi.fn() },
  aiLogger: { warn: vi.fn(), error: vi.fn() },
  authLogger: { error: vi.fn() },
}));

import {
  createReasonAction,
  deleteReasonAction,
  updateReasonAction,
} from "@/lib/actions/admin/reasons";
import { requireAdmin } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { UserError } from "@/lib/services/user-error";
import { invalidateReasonCache } from "@/lib/utils/cache-utils";
import { redirect } from "next/navigation";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const values = { label: "Fit/motivazione", order: 0, isActive: true };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireAdmin).mockResolvedValue({
    id: "admin-1",
    actor: "admin",
  } as any);
});

describe("admin guard", () => {
  const actions: [string, () => Promise<unknown>][] = [
    ["createReasonAction", () => createReasonAction(values)],
    ["updateReasonAction", () => updateReasonAction("r-1", values)],
    ["deleteReasonAction", () => deleteReasonAction("r-1")],
  ];

  for (const [name, action] of actions) {
    it(`refuses ${name} to a non-administrator before parsing`, async () => {
      vi.mocked(requireAdmin).mockRejectedValueOnce(
        new UserError("Operazione riservata agli amministratori"),
      );

      const result = await action();

      expect(result).toEqual({
        success: false,
        error: "Operazione riservata agli amministratori",
      });
      expect(prisma.reason.create).not.toHaveBeenCalled();
      expect(prisma.reason.update).not.toHaveBeenCalled();
      expect(prisma.reason.delete).not.toHaveBeenCalled();
    });
  }
});

describe("createReasonAction", () => {
  it("creates the reason with the parsed values and expires its cache", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.reason.create).mockResolvedValueOnce({
      id: "r-1",
    } as any);

    const result = await createReasonAction({ ...values, label: "  Fit  " });

    expect(result).toEqual({ success: true, reasonId: "r-1" });
    expect(prisma.reason.create).toHaveBeenCalledWith({
      data: { label: "Fit", order: 0, isActive: true },
    });
    expect(invalidateReasonCache).toHaveBeenCalledWith("r-1");
  });

  it("refuses a duplicate label", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({
      id: "r-2",
    } as any);

    const result = await createReasonAction(values);

    expect(result).toEqual({
      success: false,
      error: "Esiste già un motivo con questo nome",
    });
    expect(prisma.reason.create).not.toHaveBeenCalled();
    expect(invalidateReasonCache).not.toHaveBeenCalled();
  });

  it("returns the schema message for a too short label", async () => {
    const result = await createReasonAction({ ...values, label: "a" });

    expect(result).toEqual({
      success: false,
      error: "Il motivo deve avere almeno 2 caratteri",
    });
    expect(prisma.reason.findUnique).not.toHaveBeenCalled();
  });

  it("returns the schema message for a negative order", async () => {
    const result = await createReasonAction({ ...values, order: -1 });

    expect(result).toEqual({ success: false, error: "Ordine non valido" });
  });
});

describe("updateReasonAction", () => {
  it("refuses a reason that does not exist", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce(null);

    const result = await updateReasonAction("missing", values);

    expect(result).toEqual({
      success: false,
      error: "Motivo non trovato",
    });
    expect(prisma.reason.update).not.toHaveBeenCalled();
  });

  it("writes the values and expires the cache of the reason", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({
      id: "r-1",
    } as any);
    vi.mocked(prisma.reason.findFirst).mockResolvedValueOnce(null);

    const result = await updateReasonAction("r-1", values);

    expect(result).toEqual({ success: true });
    expect(prisma.reason.update).toHaveBeenCalledWith({
      where: { id: "r-1" },
      data: values,
    });
    expect(invalidateReasonCache).toHaveBeenCalledWith("r-1");
  });

  it("refuses the label of another reason", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({
      id: "r-1",
    } as any);
    vi.mocked(prisma.reason.findFirst).mockResolvedValueOnce({
      id: "r-2",
    } as any);

    const result = await updateReasonAction("r-1", values);

    expect(result).toEqual({
      success: false,
      error: "Esiste già un motivo con questo nome",
    });
    expect(prisma.reason.findFirst).toHaveBeenCalledWith({
      where: { label: values.label, id: { not: "r-1" } },
      select: { id: true },
    });
    expect(prisma.reason.update).not.toHaveBeenCalled();
  });
});

describe("deleteReasonAction", () => {
  it("refuses a reason that does not exist", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce(null);

    const result = await deleteReasonAction("missing");

    expect(result).toEqual({
      success: false,
      error: "Motivo non trovato",
    });
    expect(prisma.reason.delete).not.toHaveBeenCalled();
  });

  it("deletes the reason, expires it as deleted and returns to the list", async () => {
    vi.mocked(prisma.reason.findUnique).mockResolvedValueOnce({
      id: "r-1",
    } as any);

    const result = await deleteReasonAction("r-1");

    expect(result).toEqual({ success: true });
    expect(prisma.reason.delete).toHaveBeenCalledWith({ where: { id: "r-1" } });
    expect(invalidateReasonCache).toHaveBeenCalledWith("r-1", {
      deleted: true,
    });
    expect(redirect).toHaveBeenCalledWith("/admin/reasons");
  });
});
