import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    position: {
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  }),
}));

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidatePositionCache: vi.fn(),
  invalidatePositionPhaseCache: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

vi.mock("@/lib/services/positions", () => ({
  createPosition: vi.fn(),
  updatePosition: vi.fn(),
  updatePositionStatus: vi.fn(),
  deletePosition: vi.fn(),
}));

import {
  createPositionAction,
  deletePositionAction,
  updatePositionAction,
  updatePositionStatusAction,
} from "@/lib/actions/positions";
import { requireUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import {
  createPosition,
  deletePosition,
  updatePosition,
  updatePositionStatus,
} from "@/lib/services/positions";
import { UserError } from "@/lib/services/user-error";
import {
  invalidatePositionCache,
  invalidatePositionPhaseCache,
} from "@/lib/utils/cache-utils";
import { redirect } from "next/navigation";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const createValues = {
  title: "Backend Developer",
  description: "API e integrazioni",
  engagementType: "external" as const,
  pathTemplateId: "tpl-1",
};

const editValues = {
  title: "Backend Developer",
  description: "  API e integrazioni  ",
  ownerId: "owner-1",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-123", role: "user" } as never);
  vi.mocked(prisma.position.findUnique).mockResolvedValue({
    id: "pos-123",
  } as never);
  vi.mocked(prisma.position.update).mockResolvedValue({ id: "pos-123" } as never);
  vi.mocked(createPosition).mockResolvedValue({ positionId: "pos-123" });
  vi.mocked(updatePosition).mockResolvedValue(undefined);
  vi.mocked(deletePosition).mockResolvedValue(undefined);
});

describe("createPositionAction", () => {
  it("delegates to the service, invalidates both caches and redirects", async () => {
    const result = await createPositionAction(createValues);

    expect(result).toEqual({ success: true });
    expect(requireUser).toHaveBeenCalledTimes(1);
    expect(createPosition).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      createValues,
    );
    expect(invalidatePositionCache).toHaveBeenCalledWith("pos-123");
    expect(invalidatePositionPhaseCache).toHaveBeenCalledWith("pos-123");
    expect(redirect).toHaveBeenCalledWith("/dashboard/positions/pos-123?tab=percorso");
  });

  it("passes the admin role of the session user to the actor", async () => {
    vi.mocked(requireUser).mockResolvedValueOnce({
      id: "admin-1",
      role: "admin",
    } as never);

    await createPositionAction(createValues);

    expect(createPosition).toHaveBeenCalledWith(
      { userId: "admin-1", role: "admin" },
      createValues,
    );
  });

  it("returns the service refusal and neither invalidates nor redirects", async () => {
    vi.mocked(createPosition).mockRejectedValueOnce(
      new UserError("Modello di percorso non trovato"),
    );

    const result = await createPositionAction(createValues);

    expect(result).toEqual({
      success: false,
      error: "Modello di percorso non trovato",
    });
    expect(invalidatePositionCache).not.toHaveBeenCalled();
    expect(invalidatePositionPhaseCache).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("returns the validation message of the creation schema", async () => {
    const result = await createPositionAction({
      ...createValues,
      title: "A",
    });

    expect(result).toEqual({
      success: false,
      error: "Il titolo deve avere almeno 2 caratteri",
    });
    expect(createPosition).not.toHaveBeenCalled();
  });

  it("allows omitting pathTemplateId to build phases from scratch", async () => {
    await createPositionAction({
      ...createValues,
      pathTemplateId: "",
    });

    expect(createPosition).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      { ...createValues, pathTemplateId: undefined },
    );
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await createPositionAction(createValues);

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(createPosition).not.toHaveBeenCalled();
  });
});

describe("updatePositionAction", () => {
  it("updates the position, invalidates both caches and redirects", async () => {
    await updatePositionAction("pos-123", editValues);

    expect(requireUser).toHaveBeenCalledTimes(1);
    expect(updatePosition).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      "pos-123",
      {
        title: "Backend Developer",
        description: "  API e integrazioni  ",
        ownerId: "owner-1",
      },
    );
    expect(invalidatePositionCache).toHaveBeenCalledWith("pos-123");
    expect(invalidatePositionPhaseCache).toHaveBeenCalledWith("pos-123");
    expect(redirect).toHaveBeenCalledWith("/dashboard/positions/pos-123");
  });

  it("requires a signed-in user before writing", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await updatePositionAction("pos-123", editValues);

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(updatePosition).not.toHaveBeenCalled();
  });

  it("returns the service refusal", async () => {
    vi.mocked(updatePosition).mockRejectedValueOnce(
      new UserError("Il tipo di ingaggio non si cambia dopo la prima candidatura"),
    );

    const result = await updatePositionAction("pos-123", {
      ...editValues,
      engagementType: "external",
    });

    expect(result).toEqual({
      success: false,
      error: "Il tipo di ingaggio non si cambia dopo la prima candidatura",
    });
    expect(invalidatePositionCache).not.toHaveBeenCalled();
  });

  it("returns the validation message of the edit schema", async () => {
    const result = await updatePositionAction("pos-123", {
      ...editValues,
      ownerId: "",
    });

    expect(result).toEqual({ success: false, error: "Scegli un responsabile" });
    expect(updatePosition).not.toHaveBeenCalled();
  });
});

describe("deletePositionAction", () => {
  it("requires a signed-in user before deleting", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await deletePositionAction("pos-123");

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(deletePosition).not.toHaveBeenCalled();
  });

  it("deletes the position, expires the cascade and leaves navigation to the client", async () => {
    expect(await deletePositionAction("pos-123")).toEqual({ success: true });

    expect(deletePosition).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      "pos-123",
    );
    expect(invalidatePositionCache).toHaveBeenCalledWith("pos-123", {
      deleted: true,
    });
    expect(invalidatePositionPhaseCache).toHaveBeenCalledWith(
      "pos-123",
      undefined,
      { deleted: true },
    );
    expect(redirect).not.toHaveBeenCalled();
  });

  it("returns the refusal of a position with applications", async () => {
    vi.mocked(deletePosition).mockRejectedValueOnce(
      new UserError("La posizione ha candidature: chiudila invece di eliminarla"),
    );

    const result = await deletePositionAction("pos-123");

    expect(result).toEqual({
      success: false,
      error: "La posizione ha candidature: chiudila invece di eliminarla",
    });
    expect(invalidatePositionCache).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("updatePositionStatusAction", () => {
  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await updatePositionStatusAction({
      positionId: "pos-123",
      status: "open",
    });

    expect(result).toMatchObject({ success: false });
    expect(updatePositionStatus).not.toHaveBeenCalled();
  });

  it("refuses an unknown status", async () => {
    const result = await updatePositionStatusAction({
      positionId: "pos-123",
      status: "archived" as never,
    });

    expect(result).toEqual({
      success: false,
      error: "Stato della posizione non valido",
    });
    expect(updatePositionStatus).not.toHaveBeenCalled();
  });

  it("returns the service refusal without refreshing", async () => {
    vi.mocked(updatePositionStatus).mockRejectedValueOnce(
      new UserError("Posizione non trovata"),
    );

    const result = await updatePositionStatusAction({
      positionId: "nope",
      status: "open",
    });

    expect(result).toEqual({ success: false, error: "Posizione non trovata" });
    expect(invalidatePositionCache).not.toHaveBeenCalled();
  });

  it("delegates to the service and refreshes the position", async () => {
    vi.mocked(updatePositionStatus).mockResolvedValueOnce({ status: "closed" });

    const result = await updatePositionStatusAction({
      positionId: "pos-123",
      status: "closed",
    });

    expect(result).toEqual({ success: true, status: "closed" });
    expect(updatePositionStatus).toHaveBeenCalledWith(
      expect.anything(),
      "pos-123",
      "closed",
    );
    expect(invalidatePositionCache).toHaveBeenCalledWith("pos-123");
  });
});
