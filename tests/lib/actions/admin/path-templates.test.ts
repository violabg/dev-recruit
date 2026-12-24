import { beforeEach, describe, expect, it, vi } from "vitest";

const tx = {};

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    pathTemplate: { findUnique: vi.fn(), delete: vi.fn() },
    $transaction: vi.fn((callback: (client: unknown) => unknown) =>
      callback(tx),
    ),
  }),
}));

vi.mock("@/lib/services/path-templates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/path-templates")>()),
  savePathTemplate: vi.fn(),
}));

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidatePathTemplateCache: vi.fn(),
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
  createPathTemplateAction,
  deletePathTemplateAction,
  updatePathTemplateAction,
} from "@/lib/actions/admin/path-templates";
import { requireAdmin } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { databaseOver, delegatesOf } from "@/tests/mocks/memory-db";
import { savePathTemplate } from "@/lib/services/path-templates";
import { UserError } from "@/lib/services/user-error";
import { invalidatePathTemplateCache } from "@/lib/utils/cache-utils";
import { redirect } from "next/navigation";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const values = {
  name: "Standard dev",
  description: "Percorso base",
  phases: [
    { name: "Conoscitivo", type: "screening" as const },
    { name: "Tecnico", type: "technical" as const },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireAdmin).mockResolvedValue({
    id: "admin-1",
    actor: "admin",
  } as any);
  vi.mocked(prisma.$transaction).mockImplementation(
    (callback: any) => callback(tx) as any,
  );
});

describe("admin guard", () => {
  const actions: [string, () => Promise<unknown>][] = [
    ["createPathTemplateAction", () => createPathTemplateAction(values)],
    ["updatePathTemplateAction", () => updatePathTemplateAction("t-1", values)],
    ["deletePathTemplateAction", () => deletePathTemplateAction("t-1")],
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
      expect(savePathTemplate).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  }
});

describe("createPathTemplateAction", () => {
  it("saves a new template in one transaction and expires its cache", async () => {
    vi.mocked(savePathTemplate).mockResolvedValueOnce({ templateId: "t-1" });

    const result = await createPathTemplateAction(values);

    expect(result).toEqual({ success: true, templateId: "t-1" });
    expect(savePathTemplate).toHaveBeenCalledWith(
      databaseOver(tx),
      null,
      values,
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(invalidatePathTemplateCache).toHaveBeenCalledWith("t-1");
  });

  it("refuses a duplicate name reported by the service", async () => {
    vi.mocked(savePathTemplate).mockRejectedValueOnce(
      new UserError("Esiste già un modello con questo nome"),
    );

    const result = await createPathTemplateAction(values);

    expect(result).toEqual({
      success: false,
      error: "Esiste già un modello con questo nome",
    });
    expect(invalidatePathTemplateCache).not.toHaveBeenCalled();
  });

  it("refuses a template without phases", async () => {
    const result = await createPathTemplateAction({ ...values, phases: [] });

    expect(result).toEqual({
      success: false,
      error: "Aggiungi almeno una fase",
    });
    expect(savePathTemplate).not.toHaveBeenCalled();
  });

  it("refuses an unknown phase type", async () => {
    const result = await createPathTemplateAction({
      ...values,
      phases: [{ name: "Fase", type: "unknown" }] as any,
    });

    expect(result).toEqual({
      success: false,
      error: "Tipo di fase non valido",
    });
  });
});

describe("updatePathTemplateAction", () => {
  it("replaces the template's phases in one transaction", async () => {
    vi.mocked(savePathTemplate).mockResolvedValueOnce({ templateId: "t-1" });

    const result = await updatePathTemplateAction("t-1", values);

    expect(result).toEqual({ success: true });
    expect(savePathTemplate).toHaveBeenCalledWith(
      databaseOver(tx),
      "t-1",
      values,
    );
    expect(invalidatePathTemplateCache).toHaveBeenCalledWith("t-1");
  });

  it("refuses a template that does not exist", async () => {
    vi.mocked(savePathTemplate).mockRejectedValueOnce(
      new UserError("Modello non trovato"),
    );

    const result = await updatePathTemplateAction("missing", values);

    expect(result).toEqual({ success: false, error: "Modello non trovato" });
  });
});

describe("deletePathTemplateAction", () => {
  it("refuses a template that does not exist", async () => {
    vi.mocked(prisma.pathTemplate.findUnique).mockResolvedValueOnce(null);

    const result = await deletePathTemplateAction("missing");

    expect(result).toEqual({ success: false, error: "Modello non trovato" });
    expect(prisma.pathTemplate.delete).not.toHaveBeenCalled();
  });

  it("deletes the template, expires it and leaves navigation to the client", async () => {
    vi.mocked(prisma.pathTemplate.findUnique).mockResolvedValueOnce({
      id: "t-1",
    } as any);

    const result = await deletePathTemplateAction("t-1");

    expect(result).toEqual({ success: true });
    expect(prisma.pathTemplate.delete).toHaveBeenCalledWith({
      where: { id: "t-1" },
    });
    expect(invalidatePathTemplateCache).toHaveBeenCalledWith("t-1");
    expect(redirect).not.toHaveBeenCalled();
  });
});
