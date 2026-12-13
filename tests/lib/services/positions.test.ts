import { beforeEach, describe, expect, it, vi } from "vitest";

// Who may write is the access oracle's (access.oracle.test.ts): here every guard lets the call through
vi.mock("@/lib/services/access", () => ({
  assertAdmin: vi.fn(),
  assertOrganizer: vi.fn(),
  assertPhasePreparer: vi.fn(),
  assertExerciseEditor: vi.fn(),
  assertSessionMember: vi.fn(),
  assertConductor: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    position: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    positionTransfer: { create: vi.fn() },
    application: { count: vi.fn() },
    positionPhase: { count: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/data/path-templates", () => ({
  getPathTemplateById: vi.fn(),
}));

import { getPathTemplateById } from "@/lib/data/path-templates";
import prisma from "@/lib/prisma";
import type { Actor } from "@/lib/services/actor";
import {
  createPosition,
  deletePosition,
  publishPositionDraft,
  updatePosition,
  updatePositionStatus,
} from "@/lib/services/positions";

const actor: Actor = { userId: "user-123", role: "user" };

const draftValues = {
  title: "Senior Developer",
  description: "  Sviluppo full stack  ",
  experienceLevel: "senior",
  skills: ["JavaScript", "React"],
  softSkills: ["Comunicazione"],
  contractType: "full-time",
};

const createValues = {
  title: "Backend Developer",
  description: "  API e integrazioni  ",
  engagementType: "external" as const,
  pathTemplateId: "tpl-1",
};

const editValues = {
  title: "Backend Developer",
  description: "  API e integrazioni  ",
  ownerId: "owner-1",
};

const template = {
  id: "tpl-1",
  name: "Percorso standard",
  description: null,
  phases: [
    { id: "tp-1", name: "Conoscitivo", type: "screening", order: 1 },
    { id: "tp-2", name: "Tecnico", type: "technical", order: 2 },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(prisma.user.findUnique).mockResolvedValue({
    emailVerified: true,
    banned: false,
    actor: "owner",
  } as never);
  vi.mocked(prisma.user.findMany).mockResolvedValue([] as never);
  vi.mocked(prisma.position.create).mockResolvedValue({ id: "pos-123" } as never);
  vi.mocked(prisma.position.findUnique).mockResolvedValue({
    id: "pos-123",
    ownerId: "owner-1",
    engagementType: "internal",
    status: "draft",
  } as never);
  vi.mocked(prisma.application.count).mockResolvedValue(0);
  vi.mocked(prisma.positionPhase.count).mockResolvedValue(3);
  vi.mocked(getPathTemplateById).mockResolvedValue(template as never);
  vi.mocked(prisma.$transaction).mockImplementation((async (
    callback: (client: unknown) => unknown,
  ) => callback(prisma)) as never);
});

describe("createPosition: path model", () => {
  it("copies the template phases with name, type and order", async () => {
    const result = await createPosition(actor, createValues);

    expect(result).toEqual({ positionId: "pos-123" });
    expect(prisma.position.create).toHaveBeenCalledWith({
      data: {
        title: "Backend Developer",
        description: "API e integrazioni",
        experienceLevel: "",
        skills: [],
        softSkills: [],
        contractType: null,
        engagementType: "external",
        pathTemplateId: "tpl-1",
        ownerId: "user-123",
        status: "draft",
        createdBy: "user-123",
        phases: {
          create: [
            { name: "Conoscitivo", type: "screening", order: 1 },
            { name: "Tecnico", type: "technical", order: 2 },
          ],
        },
      },
      select: { id: true },
    });
  });

  it("keeps the chosen owner and creates the position in draft", async () => {
    await createPosition(actor, { ...createValues, ownerId: "owner-9" });

    expect(prisma.position.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ownerId: "owner-9",
          status: "draft",
          createdBy: "user-123",
        }),
      }),
    );
  });

  it("refuses a missing path model and writes nothing", async () => {
    vi.mocked(getPathTemplateById).mockResolvedValueOnce(null);

    await expect(createPosition(actor, createValues)).rejects.toThrow(
      "Modello di percorso non trovato",
    );
    expect(prisma.position.create).not.toHaveBeenCalled();
  });

  it("reads the template inside the transaction", async () => {
    await createPosition(actor, createValues);

    expect(getPathTemplateById).toHaveBeenCalledWith("tpl-1");
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("creates a draft position without phases when pathTemplateId is omitted", async () => {
    const { pathTemplateId: _omitted, ...withoutTemplate } = createValues;
    void _omitted;

    await createPosition(actor, withoutTemplate);

    expect(getPathTemplateById).not.toHaveBeenCalled();
    const call = vi.mocked(prisma.position.create).mock.calls[0][0] as {
      data: Record<string, unknown>;
    };
    expect(call.data).toMatchObject({
      title: "Backend Developer",
      engagementType: "external",
      pathTemplateId: null,
      status: "draft",
    });
    expect(call.data).not.toHaveProperty("phases");
  });
});

describe("createPosition: draft arm", () => {
  it("creates an internal position with no path model and no phases", async () => {
    await createPosition(actor, draftValues);

    const call = vi.mocked(prisma.position.create).mock.calls[0][0] as {
      data: Record<string, unknown>;
    };

    expect(call.data).toMatchObject({
      title: "Senior Developer",
      description: "Sviluppo full stack",
      experienceLevel: "senior",
      skills: ["JavaScript", "React"],
      softSkills: ["Comunicazione"],
      contractType: "full-time",
      engagementType: "internal",
      pathTemplateId: null,
      ownerId: "user-123",
      status: "draft",
      createdBy: "user-123",
    });
    expect(call.data).not.toHaveProperty("phases");
  });

  it("stores empty optional fields as null", async () => {
    await createPosition(actor, {
      ...draftValues,
      description: "",
      contractType: "",
      softSkills: undefined,
    });

    expect(prisma.position.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          description: null,
          contractType: null,
          softSkills: [],
        }),
      }),
    );
  });

  it("refuses invalid input with the schema message and stores nothing", async () => {
    await expect(
      createPosition(actor, { ...draftValues, skills: [] }),
    ).rejects.toThrow("Seleziona almeno una competenza.");
    expect(prisma.position.create).not.toHaveBeenCalled();
  });

  it("refuses a disabled actor before parsing or writing", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      emailVerified: true,
      banned: true,
    } as never);

    await expect(createPosition(actor, draftValues)).rejects.toThrow(
      "Sessione scaduta. Accedi di nuovo per continuare.",
    );
    expect(prisma.position.create).not.toHaveBeenCalled();
  });
});

describe("position responsible", () => {
  const interviewer = {
    emailVerified: true,
    banned: false,
    actor: "interviewer",
  } as never;

  it("refuses an interviewer as responsible of a new position", async () => {
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce({ emailVerified: true, banned: false } as never)
      .mockResolvedValueOnce(interviewer);

    await expect(
      createPosition(actor, { ...createValues, ownerId: "user-interviewer" }),
    ).rejects.toThrow(
      "Il responsabile della posizione deve essere un Responsabile o un Amministratore",
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an interviewer as new responsible on edit", async () => {
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce({ emailVerified: true, banned: false } as never)
      .mockResolvedValueOnce(interviewer);

    await expect(
      updatePosition(actor, "pos-123", editValues),
    ).rejects.toThrow(
      "Il responsabile della posizione deve essere un Responsabile o un Amministratore",
    );
    expect(prisma.position.update).not.toHaveBeenCalled();
  });

  it("accepts an Amministratore as responsible", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      emailVerified: true,
      banned: false,
      actor: "admin",
    } as never);

    await expect(
      createPosition(actor, { ...createValues, ownerId: "user-admin" }),
    ).resolves.toEqual({ positionId: "pos-123" });
  });
});

describe("updatePosition", () => {
  it("refuses an engagement change when an application exists", async () => {
    vi.mocked(prisma.application.count).mockResolvedValueOnce(3);

    await expect(
      updatePosition(actor, "pos-123", {
        ...editValues,
        engagementType: "external",
      }),
    ).rejects.toThrow("Il tipo di ingaggio non si cambia dopo la prima candidatura");

    expect(prisma.application.count).toHaveBeenCalledWith({
      where: { positionId: "pos-123" },
    });
    expect(prisma.position.update).not.toHaveBeenCalled();
  });

  it("allows the engagement change when there is no application", async () => {
    await updatePosition(actor, "pos-123", {
      ...editValues,
      engagementType: "external",
    });

    expect(prisma.position.update).toHaveBeenCalledWith({
      where: { id: "pos-123" },
      data: expect.objectContaining({
        title: "Backend Developer",
        description: "API e integrazioni",
        ownerId: "owner-1",
        engagementType: "external",
      }),
    });
  });

  it("does not count the applications when the engagement type stays", async () => {
    await updatePosition(actor, "pos-123", {
      ...editValues,
      engagementType: "internal",
    });

    expect(prisma.application.count).not.toHaveBeenCalled();
    expect(prisma.position.update).toHaveBeenCalled();
  });

  it("writes the optional extended fields it receives", async () => {
    await updatePosition(actor, "pos-123", {
      ...editValues,
      experienceLevel: "senior",
      skills: ["React"],
      softSkills: ["Comunicazione"],
      contractType: "  full-time  ",
    });

    expect(prisma.position.update).toHaveBeenCalledWith({
      where: { id: "pos-123" },
      data: expect.objectContaining({
        experienceLevel: "senior",
        skills: ["React"],
        softSkills: ["Comunicazione"],
        contractType: "full-time",
      }),
    });
  });

  it("refuses a missing position", async () => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce(null);

    await expect(updatePosition(actor, "nope", editValues)).rejects.toThrow(
      "Posizione non trovata",
    );
    expect(prisma.position.update).not.toHaveBeenCalled();
  });
});

describe("deletePosition", () => {
  it("refuses to delete a position with applications", async () => {
    vi.mocked(prisma.application.count).mockResolvedValueOnce(2);

    await expect(deletePosition(actor, "pos-123")).rejects.toThrow(
      "La posizione ha candidature: chiudila invece di eliminarla",
    );

    expect(prisma.application.count).toHaveBeenCalledWith({
      where: { positionId: "pos-123" },
    });
    expect(prisma.position.delete).not.toHaveBeenCalled();
  });

  it("deletes a position without applications", async () => {
    await deletePosition(actor, "pos-123");

    expect(prisma.position.delete).toHaveBeenCalledWith({
      where: { id: "pos-123" },
    });
  });

  it("refuses a missing position", async () => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce(null);

    await expect(deletePosition(actor, "nope")).rejects.toThrow(
      "Posizione non trovata",
    );
    expect(prisma.position.delete).not.toHaveBeenCalled();
  });
});

describe("publishPositionDraft", () => {
  it("opens a draft position", async () => {
    const result = await publishPositionDraft(actor, "pos-123");

    expect(result).toEqual({ positionId: "pos-123" });
    expect(prisma.position.findUnique).toHaveBeenCalledWith({
      where: { id: "pos-123" },
      select: { status: true },
    });
    expect(prisma.position.update).toHaveBeenCalledWith({
      where: { id: "pos-123" },
      data: { status: "open" },
    });
  });

  it("refuses a draft without phases and leaves it a draft", async () => {
    vi.mocked(prisma.positionPhase.count).mockResolvedValueOnce(0);

    await expect(publishPositionDraft(actor, "pos-123")).rejects.toThrow(
      "Aggiungi almeno una fase al percorso per aprire la posizione",
    );
    expect(prisma.position.update).not.toHaveBeenCalled();
  });

  it("refuses a missing position", async () => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce(null);

    await expect(publishPositionDraft(actor, "nope")).rejects.toThrow(
      "Posizione non trovata",
    );
    expect(prisma.position.update).not.toHaveBeenCalled();
  });

  it.each(["open", "closed"])("refuses a %s position", async (status) => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce({
      status,
    } as never);

    await expect(publishPositionDraft(actor, "pos-123")).rejects.toThrow(
      "La posizione non è una bozza",
    );
    expect(prisma.position.update).not.toHaveBeenCalled();
  });

  it("refuses a disabled actor", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);

    await expect(publishPositionDraft(actor, "pos-123")).rejects.toThrow(
      "Sessione scaduta. Accedi di nuovo per continuare.",
    );
    expect(prisma.position.findUnique).not.toHaveBeenCalled();
    expect(prisma.position.update).not.toHaveBeenCalled();
  });
});

describe("updatePositionStatus", () => {
  it.each([
    ["draft", "open"],
    ["open", "closed"],
    ["closed", "open"],
  ] as const)("moves %s to %s", async (from, to) => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce({
      status: from,
    } as never);

    const result = await updatePositionStatus(actor, "pos-123", to);

    expect(result).toEqual({ status: to });
    expect(prisma.position.update).toHaveBeenCalledWith({
      where: { id: "pos-123" },
      data: { status: to },
    });
  });

  it.each(["draft", "closed"] as const)(
    "refuses to open a %s position without phases",
    async (from) => {
      vi.mocked(prisma.position.findUnique).mockResolvedValueOnce({
        status: from,
      } as never);
      vi.mocked(prisma.positionPhase.count).mockResolvedValueOnce(0);

      await expect(
        updatePositionStatus(actor, "pos-123", "open"),
      ).rejects.toThrow(
        "Aggiungi almeno una fase al percorso per aprire la posizione",
      );
      expect(prisma.position.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["draft", "closed", "Una posizione in bozza non può passare allo stato Chiusa"],
    ["open", "draft", "Una posizione aperta non può passare allo stato Bozza"],
    ["closed", "draft", "Una posizione chiusa non può passare allo stato Bozza"],
  ] as const)("refuses %s to %s", async (from, to, message) => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce({
      status: from,
    } as never);

    await expect(updatePositionStatus(actor, "pos-123", to)).rejects.toThrow(
      message,
    );
    expect(prisma.position.update).not.toHaveBeenCalled();
  });

  it("refuses the same status", async () => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce({
      status: "open",
    } as never);

    await expect(
      updatePositionStatus(actor, "pos-123", "open"),
    ).rejects.toThrow("La posizione è già aperta");
    expect(prisma.position.update).not.toHaveBeenCalled();
  });

  it("refuses a missing position", async () => {
    vi.mocked(prisma.position.findUnique).mockResolvedValueOnce(null);

    await expect(
      updatePositionStatus(actor, "nope", "open"),
    ).rejects.toThrow("Posizione non trovata");
    expect(prisma.position.update).not.toHaveBeenCalled();
  });
});
