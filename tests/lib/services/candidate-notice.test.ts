import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  application: { findUnique: vi.fn(), update: vi.fn() },
}));
vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver(prismaMock),
}));
// Who may mark it is the access oracle's
vi.mock("@/lib/services/access", () => ({ assertOrganizer: vi.fn() }));

import { setCandidateNotified } from "@/lib/services/candidate-notice";
import { outcomeMailHref } from "@/lib/presentation/candidate-notice";

const actor = { userId: "anna", role: "user" as const };
const application = { candidateId: "c1", positionId: "p1", stage: "rejected" };

beforeEach(() => vi.clearAllMocks());

describe("setCandidateNotified", () => {
  it("stores when the candidate was told, or takes it back", async () => {
    prismaMock.application.findUnique.mockResolvedValue(application);
    expect(await setCandidateNotified(actor, { applicationId: "a1", notified: true })).toEqual({ candidateId: "c1" });
    await setCandidateNotified(actor, { applicationId: "a1", notified: false });
    expect(prismaMock.application.update.mock.calls.map(([{ where, data }]) => ({ where, data }))).toEqual([
      { where: { id: "a1" }, data: { candidateNotifiedAt: expect.any(Date) } },
      { where: { id: "a1" }, data: { candidateNotifiedAt: null } },
    ]);
  });

  it("refuses an open application: there is no outcome to tell", async () => {
    prismaMock.application.findUnique.mockResolvedValue({ ...application, stage: "in_phases" });
    await expect(setCandidateNotified(actor, { applicationId: "a1", notified: true })).rejects.toThrow("ancora aperta");
    expect(prismaMock.application.update).not.toHaveBeenCalled();
  });
});

describe("outcomeMailHref", () => {
  it("writes a different text for a positive and a negative outcome", () => {
    const mail = (stage: "hired" | "rejected") =>
      new URL(outcomeMailHref({ email: "elena@example.com", firstName: "Elena", positionTitle: "Dev & Ops", stage }));
    expect(mail("hired").searchParams.get("subject")).toBe("La tua candidatura per Dev & Ops");
    expect(mail("hired").searchParams.get("body")).toContain("esito positivo");
    expect(mail("rejected").searchParams.get("body")).toMatch(/^Ciao Elena,\n\ngrazie/);
  });
});
