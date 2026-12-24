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

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    positionPhase: {
      findUnique: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
  }),
}));

vi.mock("@/lib/services/phase-preparations", () => ({
  savePhasePreparation: vi.fn(),
}));

vi.mock("@/lib/services/ai/phase-preparation", () => ({
  generatePhasePreparation: vi.fn(),
}));

vi.mock("@/lib/services/microsoft-directory", () => ({
  isEntraRef: (value: string) => value.startsWith("entra:"),
  resolveMicrosoftInterviewerRefs: vi.fn(),
}));

vi.mock("@/lib/utils/cache-utils", () => ({
  invalidatePhasePreparationCache: vi.fn(),
  invalidateUserCache: vi.fn(),
}));

import {
  generatePhasePreparationAction,
  savePhasePreparationAction,
} from "@/lib/actions/phase-preparations";
import { requireUser } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { generatePhasePreparation } from "@/lib/services/ai/phase-preparation";
import { assertOrganizer } from "@/lib/services/access";
import { resolveMicrosoftInterviewerRefs } from "@/lib/services/microsoft-directory";
import { savePhasePreparation } from "@/lib/services/phase-preparations";
import { UserError } from "@/lib/services/user-error";
import {
  invalidatePhasePreparationCache,
  invalidateUserCache,
} from "@/lib/utils/cache-utils";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const values = {
  positionPhaseId: "phase-1",
  version: 0,
  items: [
    {
      kind: "checklist" as const,
      text: "Verifica le referenze",
      origin: "manual" as const,
    },
  ],
  interviewerIds: [],
};

const phase = {
  positionId: "pos-1",
  type: "technical" as const,
  position: {
    title: "Backend Developer",
    description: "API e integrazioni",
    engagementType: "internal" as const,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-123", role: "user" } as never);
  vi.mocked(prisma.positionPhase.findUnique).mockResolvedValue(phase as never);
  vi.mocked(savePhasePreparation).mockResolvedValue({
    version: 1,
    positionId: "pos-1",
  });
  vi.mocked(generatePhasePreparation).mockResolvedValue({
    items: [{ kind: "checklist", text: "Verifica le referenze" }],
  } as never);
});

describe("savePhasePreparationAction", () => {
  it("saves the preparation and invalidates the helper with the position and phase", async () => {
    const result = await savePhasePreparationAction(values);

    expect(result).toEqual({ success: true, version: 1, interviewerIds: [] });
    expect(requireUser).toHaveBeenCalledTimes(1);
    expect(savePhasePreparation).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      values,
    );
    expect(invalidatePhasePreparationCache).toHaveBeenCalledWith(
      "pos-1",
      "phase-1",
    );
    expect(resolveMicrosoftInterviewerRefs).not.toHaveBeenCalled();
  });

  it("checks organizer, resolves entra refs, and invalidates user cache when provisioning", async () => {
    const entraRef = "entra:a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
    vi.mocked(resolveMicrosoftInterviewerRefs).mockResolvedValueOnce({
      ids: ["u-provisioned"],
      provisionedAny: true,
    });

    const result = await savePhasePreparationAction({
      ...values,
      interviewerIds: [entraRef],
    });

    expect(result).toEqual({
      success: true,
      version: 1,
      interviewerIds: ["u-provisioned"],
    });
    expect(assertOrganizer).toHaveBeenCalledWith(
      db,
      { userId: "user-123", role: "user" },
      "pos-1",
    );
    expect(resolveMicrosoftInterviewerRefs).toHaveBeenCalledWith(db, [
      entraRef,
    ]);
    expect(invalidateUserCache).toHaveBeenCalled();
    expect(savePhasePreparation).toHaveBeenCalledWith(
      { userId: "user-123", role: "user" },
      { ...values, interviewerIds: ["u-provisioned"] },
    );
  });

  it("returns the stale-version refusal", async () => {
    vi.mocked(savePhasePreparation).mockRejectedValueOnce(
      new UserError(
        "La preparazione è stata modificata da un altro utente. Ricarica la pagina.",
      ),
    );

    const result = await savePhasePreparationAction(values);

    expect(result).toEqual({
      success: false,
      error:
        "La preparazione è stata modificata da un altro utente. Ricarica la pagina.",
    });
    expect(invalidatePhasePreparationCache).not.toHaveBeenCalled();
  });

  it("returns the schema message of an invalid item", async () => {
    const result = await savePhasePreparationAction({
      ...values,
      items: [{ kind: "checklist", text: "ab", origin: "manual" }],
    });

    expect(result).toEqual({
      success: false,
      error: "Ogni voce deve avere almeno 3 caratteri",
    });
    expect(savePhasePreparation).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await savePhasePreparationAction(values);

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(savePhasePreparation).not.toHaveBeenCalled();
  });
});

describe("generatePhasePreparationAction", () => {
  it("returns the proposed items and writes nothing", async () => {
    const result = await generatePhasePreparationAction("phase-1");

    expect(result).toEqual({
      success: true,
      items: [{ kind: "checklist", text: "Verifica le referenze" }],
    });
    expect(requireUser).toHaveBeenCalledTimes(1);
    expect(generatePhasePreparation).toHaveBeenCalledWith({
      title: "Backend Developer",
      description: "API e integrazioni",
      engagementType: "internal",
      phaseType: "technical",
    });
    // Read-only: no save, no cache invalidation, no write
    expect(savePhasePreparation).not.toHaveBeenCalled();
    expect(invalidatePhasePreparationCache).not.toHaveBeenCalled();
    expect(prisma.positionPhase.update).not.toHaveBeenCalled();
    expect(prisma.positionPhase.create).not.toHaveBeenCalled();
    expect(prisma.positionPhase.delete).not.toHaveBeenCalled();
  });

  it("uses an empty description when the position has none", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce({
      ...phase,
      position: { ...phase.position, description: null },
    } as never);

    await generatePhasePreparationAction("phase-1");

    expect(generatePhasePreparation).toHaveBeenCalledWith(
      expect.objectContaining({ description: "" }),
    );
  });

  it("refuses a missing phase", async () => {
    vi.mocked(prisma.positionPhase.findUnique).mockResolvedValueOnce(null);

    const result = await generatePhasePreparationAction("nope");

    expect(result).toEqual({ success: false, error: "Fase non trovata" });
    expect(generatePhasePreparation).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const result = await generatePhasePreparationAction("phase-1");

    expect(result).toEqual({
      success: false,
      error: "Sessione scaduta. Accedi di nuovo per continuare.",
    });
    expect(prisma.positionPhase.findUnique).not.toHaveBeenCalled();
  });
});
