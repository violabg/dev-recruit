import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/services/ai-service", () => ({ streamPositionDescription: vi.fn() }));

import { POST } from "@/app/api/positions/generate-description/route";
import { requireUser } from "@/lib/auth-server";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/services/actor";
import { streamPositionDescription } from "@/lib/services/ai-service";

const send = (body: unknown = { title: "Frontend" }) =>
  POST(
    new NextRequest("http://localhost:3000/api/positions/generate-description", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireUser).mockResolvedValue({ id: "u-1", actor: "recruiter" } as never);
  vi.mocked(streamPositionDescription).mockResolvedValue({
    toTextStreamResponse: () => new Response("Cerchiamo una persona"),
  } as never);
});

describe("POST /api/positions/generate-description", () => {
  it("streams the description to who may edit a position", async () => {
    const response = await send();

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("Cerchiamo una persona");
    expect(streamPositionDescription).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Frontend" }),
    );
  });

  it("says that the session has expired", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("UNAUTHENTICATED"));

    const response = await send();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: SESSION_EXPIRED_MESSAGE });
    expect(streamPositionDescription).not.toHaveBeenCalled();
  });

  it("refuses an interviewer", async () => {
    vi.mocked(requireUser).mockResolvedValueOnce({ id: "u-2", actor: "interviewer" } as never);

    const response = await send();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Accesso non disponibile" });
    expect(streamPositionDescription).not.toHaveBeenCalled();
  });

  it("refuses data of the wrong shape", async () => {
    const response = await send({ title: 3 });

    expect(response.status).toBe(400);
    expect(streamPositionDescription).not.toHaveBeenCalled();
  });

  it("never shows the technical text of a failure", async () => {
    vi.mocked(streamPositionDescription).mockRejectedValueOnce(new Error("socket hang up"));

    const response = await send();

    expect(response.status).toBe(500);
    expect((await response.json()).error).toMatch(/^Servizio AI temporaneamente/);
  });
});
