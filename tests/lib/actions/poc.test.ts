import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", async () => ({
  db: (await import("@/tests/mocks/memory-db")).databaseOver({
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
  }),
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

import { selectPocUserAction } from "@/lib/actions/poc";
import { requireSignedInAdmin } from "@/lib/auth-server";
import { db } from "@/lib/db";
import { delegatesOf } from "@/tests/mocks/memory-db";
import { UserError } from "@/lib/services/user-error";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** What the mocked queries answer, and what they were asked */
const prisma = delegatesOf(db);

const cookieStore = {
  get: vi.fn(),
  set: vi.fn(),
  delete: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireSignedInAdmin).mockResolvedValue({
    id: "admin-1",
    actor: "admin",
  } as any);
  vi.mocked(cookies).mockReturnValue(cookieStore as any);
  vi.stubEnv("POC_MODE", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.POC_MODE;
});

describe("selectPocUserAction", () => {
  it("refuses a non-admin caller before reading the database", async () => {
    vi.mocked(requireSignedInAdmin).mockRejectedValueOnce(
      new UserError("Operazione riservata agli amministratori"),
    );

    const result = await selectPocUserAction("u-2");

    expect(result).toEqual({
      success: false,
      error: "Operazione riservata agli amministratori",
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(cookieStore.set).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refuses when the flag is off", async () => {
    vi.stubEnv("POC_MODE", "false");

    const result = await selectPocUserAction("u-2");

    expect(result).toEqual({
      success: false,
      error: "Selettore utente disponibile solo nella modalità POC",
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refuses an id that does not exist", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);

    const result = await selectPocUserAction("missing");

    expect(result).toEqual({
      success: false,
      error: "Utente non disponibile",
    });
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it("refuses a banned user", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "u-2",
      actor: "interviewer",
      banned: true,
    } as any);

    const result = await selectPocUserAction("u-2");

    expect(result).toEqual({
      success: false,
      error: "Utente non disponibile",
    });
    expect(cookieStore.set).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("writes the cookie and sends a Responsabile to the work area", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "u-2",
      actor: "owner",
      banned: false,
    } as any);

    const result = await selectPocUserAction("u-2");

    expect(result).toEqual({ success: true });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "u-2" },
      select: { id: true, actor: true, banned: true },
    });
    expect(cookieStore.set).toHaveBeenCalledWith(
      "dr-poc-user",
      "u-2",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      }),
    );
    expect(redirect).toHaveBeenCalledWith("/dashboard");
  });

  it("sends an Amministratore to the admin area", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "u-3",
      actor: "admin",
      banned: false,
    } as any);

    await selectPocUserAction("u-3");

    expect(cookieStore.set).toHaveBeenCalledWith(
      "dr-poc-user",
      "u-3",
      expect.any(Object),
    );
    expect(redirect).toHaveBeenCalledWith("/admin");
  });

  it("writes no data row", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "u-2",
      actor: "owner",
      banned: false,
    } as any);

    await selectPocUserAction("u-2");

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });
});
