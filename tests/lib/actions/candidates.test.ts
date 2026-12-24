import { beforeEach, describe, expect, it, vi } from "vitest";
import { databaseOver } from "@/tests/mocks/memory-db";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

const prismaMock = vi.hoisted(() => ({
  candidate: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  position: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));

const storage = vi.hoisted(() => ({
  uploadResumeToR2: vi.fn(),
  deleteResumeFromR2: vi.fn(),
  validateResumeFile: vi.fn(),
}));
vi.mock("@/lib/services/r2-storage", () => storage);

const logger = vi.hoisted(() => ({ storageLogger: { error: vi.fn() } }));
vi.mock("@/lib/services/logger", () => logger);

const applications = vi.hoisted(() => ({ otherResponsibleNames: vi.fn() }));
vi.mock("@/lib/services/applications", () => applications);

const cache = vi.hoisted(() => ({ invalidateCandidateCache: vi.fn() }));
vi.mock("@/lib/utils/cache-utils", () => cache);

import { redirect } from "next/navigation";
import {
  applyAsCandidateAction,
  createCandidateAction,
  deleteCandidateAction,
  settleProposedResumeAction,
  updateCandidateAction,
} from "@/lib/actions/candidates";
import { requireUser } from "@/lib/auth-server";

const form = (fields: Record<string, string>) => {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.append(key, value);
  }
  return formData;
};

const validForm = (overrides: Record<string, string> = {}) =>
  form({
    firstName: "Elena",
    lastName: "Ricci",
    email: "elena@example.com",
    positionIds: JSON.stringify(["pos-1"]),
    ...overrides,
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "user-1" } as never);
  applications.otherResponsibleNames.mockResolvedValue(["Anna Conti"]);
  storage.validateResumeFile.mockReturnValue({ valid: true });
  storage.uploadResumeToR2.mockResolvedValue("cand-1/cv.pdf");
  storage.deleteResumeFromR2.mockResolvedValue(undefined);
});

describe("createCandidateAction", () => {
  it("refuses an email already used", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({ id: "cand-2" });
    expect(await createCandidateAction(validForm())).toEqual({
      success: false,
      error: "Esiste già un candidato con questa email",
    });
  });

  it("refuses unknown positions", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    prismaMock.position.findMany.mockResolvedValue([]);
    expect(await createCandidateAction(validForm())).toEqual({
      success: false,
      error: "Una o più posizioni selezionate non sono valide",
    });
  });

  it("creates the candidate with its applications", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    prismaMock.position.findMany.mockResolvedValue([{ id: "pos-1" }]);
    prismaMock.candidate.create.mockResolvedValue({ id: "cand-1" });

    const result = await createCandidateAction(validForm());

    expect(result).toEqual({
      success: true,
      candidateId: "cand-1",
      responsibles: ["Anna Conti"],
      uploadFailed: false,
    });
    expect(applications.otherResponsibleNames).toHaveBeenCalledWith(databaseOver(prismaMock), ["pos-1"], "user-1");
    expect(prismaMock.candidate.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        firstName: "Elena",
        lastName: "Ricci",
        email: "elena@example.com",
        createdBy: "user-1",
        applications: { create: [{ positionId: "pos-1" }] },
      }),
      select: { id: true },
    });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionIds: ["pos-1"],
    });
  });

  it("deletes the candidate when the resume is invalid", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    prismaMock.position.findMany.mockResolvedValue([{ id: "pos-1" }]);
    prismaMock.candidate.create.mockResolvedValue({ id: "cand-1" });
    storage.validateResumeFile.mockReturnValue({
      valid: false,
      error: "File troppo grande",
    });
    const formData = validForm();
    formData.append(
      "resumeFile",
      new File(["contenuto"], "cv.pdf", { type: "application/pdf" }),
    );

    expect(await createCandidateAction(formData)).toEqual({
      success: false,
      error: "File troppo grande",
    });
    expect(prismaMock.candidate.delete).toHaveBeenCalledWith({
      where: { id: "cand-1" },
    });
  });
});

describe("applyAsCandidateAction", () => {
  it("refuses a position that no longer accepts applications", async () => {
    prismaMock.position.findMany.mockResolvedValue([]);
    expect(await applyAsCandidateAction(validForm())).toEqual({
      success: false,
      error:
        "Una o più posizioni non accettano più candidature. Ricarica la pagina per vedere quelle aperte.",
    });
  });

  it("creates an unknown candidate without a creator", async () => {
    prismaMock.position.findMany.mockResolvedValue([{ id: "pos-1" }]);
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    prismaMock.candidate.create.mockResolvedValue({ id: "cand-1" });

    const result = await applyAsCandidateAction(validForm());

    expect(result).toEqual({ success: true });
    expect(prismaMock.candidate.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ createdBy: null }),
      select: { id: true },
    });
  });

  it("adds only the positions without an application for a known candidate", async () => {
    prismaMock.position.findMany.mockResolvedValue([
      { id: "pos-1" },
      { id: "pos-2" },
    ]);
    prismaMock.candidate.findUnique.mockResolvedValue({
      id: "cand-1",
      resumeUrl: null,
      applications: [{ positionId: "pos-1" }],
    });

    await applyAsCandidateAction(
      validForm({ positionIds: JSON.stringify(["pos-1", "pos-2"]) }),
    );

    expect(prismaMock.candidate.update).toHaveBeenCalledWith({
      where: { id: "cand-1" },
      data: { applications: { create: [{ positionId: "pos-2" }] } },
    });
  });

  const formWithResume = () => {
    const form = validForm();
    form.set("resumeFile", new File(["demo"], "other.pdf", { type: "application/pdf" }));
    return form;
  };

  it("keeps the CV of a known email and stores the new one as a proposal", async () => {
    prismaMock.position.findMany.mockResolvedValue([{ id: "pos-1" }]);
    prismaMock.candidate.findUnique.mockResolvedValue({ id: "cand-1", proposedResumeUrl: null, applications: [] });
    storage.uploadResumeToR2.mockResolvedValue("cand-1/new.pdf");
    expect(await applyAsCandidateAction(formWithResume())).toEqual({ success: true });
    expect(prismaMock.candidate.update).toHaveBeenLastCalledWith({
      where: { id: "cand-1" },
      data: { proposedResumeUrl: "cand-1/new.pdf", proposedResumeAt: expect.any(Date) },
    });
    expect(storage.deleteResumeFromR2).not.toHaveBeenCalled();
  });

  it("stores the proposal also without a new position, in place of the older one", async () => {
    prismaMock.position.findMany.mockResolvedValue([{ id: "pos-1" }]);
    prismaMock.candidate.findUnique.mockResolvedValue({ id: "cand-1", proposedResumeUrl: "cand-1/older.pdf", applications: [{ positionId: "pos-1" }] });
    expect(await applyAsCandidateAction(formWithResume())).toEqual({ success: true });
    expect(prismaMock.candidate.update).toHaveBeenCalledTimes(1);
    expect(storage.deleteResumeFromR2).toHaveBeenCalledWith("cand-1/older.pdf");
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({ candidateId: "cand-1", positionIds: [] });
  });

  it("answers the same when the proposal cannot be stored", async () => {
    prismaMock.position.findMany.mockResolvedValue([{ id: "pos-1" }]);
    prismaMock.candidate.findUnique.mockResolvedValue({ id: "cand-1", proposedResumeUrl: "cand-1/older.pdf", applications: [] });
    storage.uploadResumeToR2.mockRejectedValueOnce(new Error("offline"));
    expect(await applyAsCandidateAction(formWithResume())).toEqual({ success: true });
    expect(storage.deleteResumeFromR2).not.toHaveBeenCalled();
  });

  it("writes nothing when the candidate already applied everywhere", async () => {
    prismaMock.position.findMany.mockResolvedValue([{ id: "pos-1" }]);
    prismaMock.candidate.findUnique.mockResolvedValue({
      id: "cand-1",
      resumeUrl: null,
      applications: [{ positionId: "pos-1" }],
    });

    expect(await applyAsCandidateAction(validForm())).toEqual({ success: true });
    expect(prismaMock.candidate.update).not.toHaveBeenCalled();
  });
});

describe("settleProposedResumeAction", () => {
  const candidate = {
    email: "elena@example.com",
    resumeUrl: "cand-1/old.pdf",
    proposedResumeUrl: "cand-1/new.pdf",
    applications: [{ positionId: "pos-1" }],
  };
  const choice = { candidateId: "cand-1", url: "cand-1/new.pdf" };

  it("accepted, the new CV replaces the old one and past notes stay", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(candidate);
    prismaMock.candidate.update.mockResolvedValue({ id: "cand-1" });
    expect(await settleProposedResumeAction({ ...choice, accept: true })).toMatchObject({ success: true });
    expect(prismaMock.candidate.update).toHaveBeenCalledWith({
      where: { id: "cand-1", proposedResumeUrl: "cand-1/new.pdf" },
      data: expect.objectContaining({
        resumeUrl: "cand-1/new.pdf",
        proposedResumeUrl: null,
        proposedResumeAt: null,
        evaluations: expect.anything(),
      }),
    });
    expect(storage.deleteResumeFromR2.mock.calls).toEqual([["cand-1/old.pdf"]]);
  });

  it("thrown away, only the new file goes", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(candidate);
    prismaMock.candidate.update.mockResolvedValue({ id: "cand-1" });
    expect(await settleProposedResumeAction({ ...choice, accept: false })).toMatchObject({ success: true });
    expect(prismaMock.candidate.update.mock.calls[0]![0].data).toEqual({ proposedResumeUrl: null, proposedResumeAt: null });
    expect(storage.deleteResumeFromR2.mock.calls).toEqual([["cand-1/new.pdf"]]);
  });

  it("never settles a CV the person did not look at", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({ ...candidate, proposedResumeUrl: "cand-1/newer.pdf" });
    expect(await settleProposedResumeAction({ ...choice, accept: true })).toEqual({
      success: false,
      error: "Nel frattempo è arrivato un altro CV: ricarica la pagina",
    });
    expect(prismaMock.candidate.update).not.toHaveBeenCalled();
  });

  it("refuses an interviewer", async () => {
    vi.mocked(requireUser).mockResolvedValue({ id: "user-1", actor: "interviewer" } as never);
    expect(await settleProposedResumeAction({ ...choice, accept: true })).toMatchObject({ success: false });
    expect(prismaMock.candidate.findUnique).not.toHaveBeenCalled();
  });
});

describe("updateCandidateAction", () => {
  it("keeps the previous file and assessment when a replacement fails", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      email: "elena@example.com", resumeUrl: "old.pdf", applications: [],
    });
    storage.uploadResumeToR2.mockRejectedValueOnce(new Error("offline"));
    const form = validForm();
    form.set("resumeFile", new File(["demo"], "cv.pdf", { type: "application/pdf" }));
    expect(await updateCandidateAction("cand-1", form)).toMatchObject({ success: false });
    expect(prismaMock.candidate.update).not.toHaveBeenCalled();
    expect(storage.deleteResumeFromR2).not.toHaveBeenCalled();
  });

  it("refuses an unknown candidate", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    expect(
      await updateCandidateAction("cand-1", validForm({ firstName: "Elena" })),
    ).toEqual({ success: false, error: "Candidato non trovato" });
  });

  it("refuses an email of another candidate", async () => {
    prismaMock.candidate.findUnique
      .mockResolvedValueOnce({
        email: "old@example.com",
        resumeUrl: null,
        applications: [{ positionId: "pos-1" }],
      })
      .mockResolvedValueOnce({ id: "cand-2" });

    const result = await updateCandidateAction("cand-1", validForm());
    expect(result).toEqual({
      success: false,
      error: "Esiste già un candidato con questa email",
    });
  });

  it("refuses when nothing changes", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      email: "elena@example.com",
      resumeUrl: null,
      applications: [{ positionId: "pos-1" }],
    });

    const result = await updateCandidateAction("cand-1", form({}));
    expect(result).toEqual({
      success: false,
      error: "Nessun aggiornamento rilevato",
    });
  });

  it("updates the fields and clears the note when doNotContact is false", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      email: "old@example.com",
      resumeUrl: null,
      applications: [{ positionId: "pos-1" }],
    });

    const result = await updateCandidateAction(
      "cand-1",
      form({
        firstName: "Elena",
        doNotContact: "false",
        doNotContactNote: "Nota vecchia",
      }),
    );

    expect(result).toEqual({ success: true });
    expect(prismaMock.candidate.update).toHaveBeenCalledWith({
      where: { id: "cand-1" },
      data: { firstName: "Elena", doNotContact: false, doNotContactNote: null },
    });
  });
});

describe("deleteCandidateAction", () => {
  beforeEach(() => {
    vi.mocked(requireUser).mockResolvedValue({ id: "user-1", actor: "admin" } as never);
  });

  it.each(["owner", "interviewer"])("blocks cascade deletion by %s", async (actor) => {
    vi.mocked(requireUser).mockResolvedValue({ id: "user-1", actor } as never);
    expect(await deleteCandidateAction("cand-1")).toMatchObject({ success: false });
    expect(prismaMock.candidate.delete).not.toHaveBeenCalled();
  });
  it("deletes the candidate and the resume, and leaves navigation to the client", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      email: "elena@example.com",
      resumeUrl: "cand-1/cv.pdf",
      applications: [{ positionId: "pos-1" }],
    });

    const result = await deleteCandidateAction("cand-1");

    expect(result).toEqual({ success: true });
    expect(storage.deleteResumeFromR2).toHaveBeenCalledWith("cand-1/cv.pdf");
    expect(prismaMock.candidate.delete).toHaveBeenCalledWith({
      where: { id: "cand-1" },
    });
    expect(cache.invalidateCandidateCache).toHaveBeenCalledWith({
      candidateId: "cand-1",
      positionIds: ["pos-1"],
      deleted: true,
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("keeps deleting when the storage delete fails", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue({
      email: "elena@example.com",
      resumeUrl: "cand-1/cv.pdf",
      applications: [],
    });
    storage.deleteResumeFromR2.mockRejectedValue(new Error("r2"));

    expect(await deleteCandidateAction("cand-1")).toEqual({ success: true });
    expect(prismaMock.candidate.delete).toHaveBeenCalled();
  });

  it("returns the not-found refusal", async () => {
    prismaMock.candidate.findUnique.mockResolvedValue(null);
    expect(await deleteCandidateAction("cand-1")).toEqual({
      success: false,
      error: "Candidato non trovato",
    });
  });
});
